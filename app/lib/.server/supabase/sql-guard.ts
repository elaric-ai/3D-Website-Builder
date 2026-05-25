/**
 * SQL Safety Guards
 * Validates and sanitizes SQL queries to prevent dangerous operations
 */

// Blocked SQL patterns (case-insensitive)
const BLOCKED_PATTERNS = [
  /DROP\s+SCHEMA\s+public/i,
  /DROP\s+DATABASE/i,
  /ALTER\s+SYSTEM/i,
  /DROP\s+ROLE/i,
  /CREATE\s+ROLE/i,
  /ALTER\s+ROLE/i,
  /DROP\s+USER/i,
  /CREATE\s+USER/i,
  /ALTER\s+USER/i,
  /GRANT\s+/i,
  /REVOKE\s+/i,
  /DROP\s+FUNCTION\s+create_project_schema/i,
  /DROP\s+FUNCTION\s+delete_project_schema/i,
  /DROP\s+FUNCTION\s+insert_log/i,
  /DROP\s+FUNCTION\s+execute_sql/i,
  /SET\s+ROLE/i,
  /RESET\s+ROLE/i,
];

// Allowed SQL operations
const ALLOWED_OPERATIONS = [
  'SELECT',
  'INSERT',
  'UPDATE',
  'DELETE',
  'CREATE TABLE',
  'ALTER TABLE',
  'DROP TABLE',
  'CREATE INDEX',
  'DROP INDEX',
  'TRUNCATE',
];

export interface SQLValidationResult {
  valid: boolean;
  error?: string;
  warnings?: string[];
}

/**
 * Validate SQL query for safety
 */
export function validateSQL(sql: string): SQLValidationResult {
  const trimmedSQL = sql.trim();
  const upperSQL = trimmedSQL.toUpperCase();

  // Check if empty
  if (!trimmedSQL) {
    return { valid: false, error: 'SQL query cannot be empty' };
  }

  // Check for blocked patterns
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(trimmedSQL)) {
      return {
        valid: false,
        error: `Blocked operation detected: ${pattern.source}`,
      };
    }
  }

  // Check for multiple statements (prevent SQL injection)
  const statements = trimmedSQL.split(';').filter((s) => s.trim());
  if (statements.length > 1) {
    return {
      valid: false,
      error: 'Multiple SQL statements not allowed. Execute one at a time.',
    };
  }

  // Warn about potentially dangerous operations
  const warnings: string[] = [];

  if (upperSQL.includes('DROP TABLE')) {
    warnings.push('Warning: DROP TABLE will permanently delete data');
  }

  if (upperSQL.includes('TRUNCATE')) {
    warnings.push('Warning: TRUNCATE will delete all rows from the table');
  }

  if (upperSQL.includes('DELETE') && !upperSQL.includes('WHERE')) {
    warnings.push('Warning: DELETE without WHERE will remove all rows');
  }

  if (upperSQL.includes('UPDATE') && !upperSQL.includes('WHERE')) {
    warnings.push('Warning: UPDATE without WHERE will modify all rows');
  }

  return {
    valid: true,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

/**
 * Wrap SQL with project schema context
 */
export function wrapWithSchema(sql: string, projectId: string): string {
  const schema = `project_${projectId.replace(/-/g, '_')}`;
  return `SET search_path TO ${schema}, public;\n${sql}`;
}

/**
 * Sanitize table name (prevent SQL injection)
 */
export function sanitizeIdentifier(identifier: string): string {
  // Remove any characters that aren't alphanumeric or underscore
  const sanitized = identifier.replace(/[^a-zA-Z0-9_]/g, '');

  // Ensure it doesn't start with a number
  if (/^\d/.test(sanitized)) {
    return `_${sanitized}`;
  }

  // Ensure it's not empty
  if (!sanitized) {
    throw new Error('Invalid identifier: must contain alphanumeric characters');
  }

  return sanitized;
}

/**
 * Validate table name
 */
export function validateTableName(tableName: string): SQLValidationResult {
  if (!tableName || tableName.trim().length === 0) {
    return { valid: false, error: 'Table name cannot be empty' };
  }

  if (tableName.length > 63) {
    return { valid: false, error: 'Table name too long (max 63 characters)' };
  }

  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tableName)) {
    return {
      valid: false,
      error: 'Table name must start with letter or underscore and contain only alphanumeric characters',
    };
  }

  // Reserved table names
  const reserved = ['app_logs', 'migrations', 'pg_', 'sql_'];
  if (reserved.some((r) => tableName.toLowerCase().startsWith(r))) {
    return { valid: false, error: `Table name cannot start with reserved prefix: ${reserved.join(', ')}` };
  }

  return { valid: true };
}

/**
 * Validate column definition
 */
export function validateColumnDefinition(column: {
  name: string;
  type: string;
  nullable?: boolean;
  default?: string;
}): SQLValidationResult {
  // Validate column name
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(column.name)) {
    return {
      valid: false,
      error: `Invalid column name: ${column.name}`,
    };
  }

  // Validate column type
  const validTypes = [
    'text',
    'varchar',
    'char',
    'int',
    'integer',
    'bigint',
    'smallint',
    'decimal',
    'numeric',
    'real',
    'double precision',
    'boolean',
    'date',
    'timestamp',
    'timestamptz',
    'time',
    'timetz',
    'uuid',
    'json',
    'jsonb',
    'bytea',
  ];

  const typeMatch = column.type.toLowerCase().match(/^([a-z\s]+)(\(.*\))?$/);
  if (!typeMatch) {
    return { valid: false, error: `Invalid column type: ${column.type}` };
  }

  const baseType = typeMatch[1].trim();
  if (!validTypes.includes(baseType)) {
    return {
      valid: false,
      error: `Unsupported column type: ${baseType}. Allowed types: ${validTypes.join(', ')}`,
    };
  }

  return { valid: true };
}

/**
 * Build safe CREATE TABLE statement
 */
export function buildCreateTableSQL(
  tableName: string,
  columns: Array<{
    name: string;
    type: string;
    nullable?: boolean;
    default?: string;
    primaryKey?: boolean;
  }>
): string {
  const sanitizedTable = sanitizeIdentifier(tableName);

  const columnDefs = columns.map((col) => {
    const sanitizedName = sanitizeIdentifier(col.name);
    let def = `${sanitizedName} ${col.type}`;

    if (col.primaryKey) {
      def += ' PRIMARY KEY';
    }

    if (!col.nullable && !col.primaryKey) {
      def += ' NOT NULL';
    }

    if (col.default !== undefined) {
      // Handle different default value types
      const defaultValue = col.default.trim();
      
      // Replace uuid_generate_v4() with gen_random_uuid() (built-in PostgreSQL 13+)
      const normalizedDefault = defaultValue.replace(/uuid_generate_v4\(\)/gi, 'gen_random_uuid()');
      
      // Check if it's a function call (contains parentheses)
      if (normalizedDefault.includes('(') && normalizedDefault.includes(')')) {
        // It's a function like now(), gen_random_uuid(), etc.
        def += ` DEFAULT ${normalizedDefault}`;
      }
      // Check if it's a SQL keyword like CURRENT_TIMESTAMP, NULL, TRUE, FALSE
      else if (/^(CURRENT_TIMESTAMP|CURRENT_DATE|CURRENT_TIME|NULL|TRUE|FALSE)$/i.test(defaultValue)) {
        def += ` DEFAULT ${defaultValue}`;
      }
      // Check if it's a number
      else if (/^-?\d+(\.\d+)?$/.test(defaultValue)) {
        def += ` DEFAULT ${defaultValue}`;
      }
      // Otherwise treat it as a string literal and quote it
      else {
        def += ` DEFAULT '${defaultValue.replace(/'/g, "''")}'`;
      }
    }

    return def;
  });

  return `CREATE TABLE ${sanitizedTable} (\n  ${columnDefs.join(',\n  ')}\n);`;
}
