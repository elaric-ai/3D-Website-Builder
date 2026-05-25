import { describe, it, expect } from 'vitest';
import { validateSQL, validateTableName, sanitizeIdentifier, buildCreateTableSQL } from '../sql-guard';

describe('SQL Guard', () => {
  describe('validateSQL', () => {
    it('should block DROP SCHEMA public', () => {
      const result = validateSQL('DROP SCHEMA public');
      expect(result.valid).toBe(false);
    });

    it('should block DROP DATABASE', () => {
      const result = validateSQL('DROP DATABASE mydb');
      expect(result.valid).toBe(false);
    });

    it('should allow SELECT queries', () => {
      const result = validateSQL('SELECT * FROM users');
      expect(result.valid).toBe(true);
    });

    it('should warn about DELETE without WHERE', () => {
      const result = validateSQL('DELETE FROM users');
      expect(result.valid).toBe(true);
      expect(result.warnings).toBeDefined();
    });
  });

  describe('validateTableName', () => {
    it('should accept valid table names', () => {
      expect(validateTableName('users').valid).toBe(true);
      expect(validateTableName('user_profiles').valid).toBe(true);
    });

    it('should reject invalid table names', () => {
      expect(validateTableName('').valid).toBe(false);
      expect(validateTableName('123users').valid).toBe(false);
      expect(validateTableName('user-profiles').valid).toBe(false);
    });
  });

  describe('sanitizeIdentifier', () => {
    it('should remove special characters', () => {
      expect(sanitizeIdentifier('user-name')).toBe('username');
      expect(sanitizeIdentifier('user@email')).toBe('useremail');
    });

    it('should prefix numbers', () => {
      expect(sanitizeIdentifier('123table')).toBe('_123table');
    });
  });

  describe('buildCreateTableSQL', () => {
    it('should build valid CREATE TABLE statement', () => {
      const sql = buildCreateTableSQL('users', [
        { name: 'id', type: 'uuid', primaryKey: true },
        { name: 'email', type: 'text', nullable: false },
      ]);
      expect(sql).toContain('CREATE TABLE users');
      expect(sql).toContain('id uuid PRIMARY KEY');
      expect(sql).toContain('email text NOT NULL');
    });
  });
});
