/**
 * Database Client Template
 * This template is used by the AI to generate database access code for user apps
 * It routes all database operations through the platform's proxy API
 */

export const DATABASE_CLIENT_TEMPLATE = `/**
 * Database Client
 * Connects to your cloud database through the platform's secure proxy
 * No credentials needed - authentication is handled automatically
 */

class DatabaseClient {
  constructor(projectId) {
    this.projectId = projectId;
    // Safe way to get base URL without CORS issues
    // In WebContainer (iframe), use relative path which will resolve to parent
    this.baseUrl = '';  // Empty string = relative to current origin, works in iframe
  }

  /**
   * Select a table to perform operations on
   * @param {string} table - Table name
   * @returns {Object} Query builder with select, insert, update, delete methods
   */
  from(table) {
    const self = this;
    
    return {
      /**
       * Select data from table
       * @param {string} columns - Columns to select (default: '*')
       * @returns {Object} Query builder with filter methods
       */
      select: function(columns = '*') {
        const filters = {};
        let limitValue = undefined;
        
        const builder = {
          /**
           * Filter by equality
           * @param {string} column - Column name
           * @param {any} value - Value to match
           */
          eq: function(column, value) {
            filters.eq = { column, value };
            return builder;
          },
          
          /**
           * Filter by inequality
           * @param {string} column - Column name
           * @param {any} value - Value to not match
           */
          neq: function(column, value) {
            filters.neq = { column, value };
            return builder;
          },
          
          /**
           * Filter by greater than
           * @param {string} column - Column name
           * @param {any} value - Minimum value (exclusive)
           */
          gt: function(column, value) {
            filters.gt = { column, value };
            return builder;
          },
          
          /**
           * Filter by less than
           * @param {string} column - Column name
           * @param {any} value - Maximum value (exclusive)
           */
          lt: function(column, value) {
            filters.lt = { column, value };
            return builder;
          },
          
          /**
           * Limit number of results
           * @param {number} count - Maximum number of rows to return
           */
          limit: function(count) {
            limitValue = count;
            return builder;
          },
          
          /**
           * Get single row (adds limit 1 and returns first result)
           */
          single: async function() {
            limitValue = 1;
            const response = await fetch(\`\${self.baseUrl}/api/cloud/db-proxy\`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                projectId: self.projectId,
                operation: 'select',
                table,
                columns,
                filters: Object.keys(filters).length > 0 ? { ...filters, limit: limitValue } : { limit: limitValue }
              })
            });
            
            const result = await response.json();
            
            if (!response.ok) {
              return { data: null, error: result.error || 'Query failed' };
            }
            
            return { 
              data: result.data && result.data.length > 0 ? result.data[0] : null, 
              error: null 
            };
          }
        };
        
        // Make builder thenable so it can be awaited directly
        builder.then = async function(resolve, reject) {
          try {
            const response = await fetch(\`\${self.baseUrl}/api/cloud/db-proxy\`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                projectId: self.projectId,
                operation: 'select',
                table,
                columns,
                filters: Object.keys(filters).length > 0 ? { ...filters, limit: limitValue } : (limitValue ? { limit: limitValue } : undefined)
              })
            });
            
            const result = await response.json();
            
            if (!response.ok) {
              resolve({ data: null, error: result.error || 'Query failed' });
            } else {
              resolve({ data: result.data || [], error: null });
            }
          } catch (error) {
            resolve({ data: null, error: error.message });
          }
        };
        
        return builder;
      },
      
      /**
       * Insert data into table
       * @param {Object|Array} data - Single object or array of objects to insert
       * @returns {Promise} Promise resolving to { data, error }
       */
      insert: async function(data) {
        try {
          const response = await fetch(\`\${self.baseUrl}/api/cloud/db-proxy\`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              projectId: self.projectId,
              operation: 'insert',
              table,
              data
            })
          });
          
          const result = await response.json();
          
          if (!response.ok) {
            return { data: null, error: result.error || 'Insert failed' };
          }
          
          return { data: result.data || [], error: null };
        } catch (error) {
          return { data: null, error: error.message };
        }
      },
      
      /**
       * Update data in table
       * @param {Object} data - Object with fields to update
       * @returns {Object} Query builder with filter methods
       */
      update: function(data) {
        const filters = {};
        
        const builder = {
          /**
           * Filter by equality
           * @param {string} column - Column name
           * @param {any} value - Value to match
           */
          eq: async function(column, value) {
            filters.eq = { column, value };
            
            try {
              const response = await fetch(\`\${self.baseUrl}/api/cloud/db-proxy\`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  projectId: self.projectId,
                  operation: 'update',
                  table,
                  data,
                  filters
                })
              });
              
              const result = await response.json();
              
              if (!response.ok) {
                return { data: null, error: result.error || 'Update failed' };
              }
              
              return { data: result.data || [], error: null };
            } catch (error) {
              return { data: null, error: error.message };
            }
          }
        };
        
        return builder;
      },
      
      /**
       * Delete data from table
       * @returns {Object} Query builder with filter methods
       */
      delete: function() {
        const filters = {};
        
        const builder = {
          /**
           * Filter by equality
           * @param {string} column - Column name
           * @param {any} value - Value to match
           */
          eq: async function(column, value) {
            filters.eq = { column, value };
            
            try {
              const response = await fetch(\`\${self.baseUrl}/api/cloud/db-proxy\`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  projectId: self.projectId,
                  operation: 'delete',
                  table,
                  filters
                })
              });
              
              const result = await response.json();
              
              if (!response.ok) {
                return { data: null, error: result.error || 'Delete failed' };
              }
              
              return { data: result.data || [], error: null };
            } catch (error) {
              return { data: null, error: error.message };
            }
          }
        };
        
        return builder;
      }
    };
  }
}

// Export singleton with project ID placeholder
// The platform will inject the actual project ID when generating files
export const db = new DatabaseClient('__PROJECT_ID__');
`;
