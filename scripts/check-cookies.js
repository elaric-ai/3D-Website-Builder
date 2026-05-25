// Debug script to check cookie sizes
// Run in browser console

console.log('=== Cookie Size Analysis ===');

const cookies = document.cookie.split(';');
let totalSize = 0;

cookies.forEach(cookie => {
  const size = new Blob([cookie]).size;
  totalSize += size;
  console.log(`${cookie.trim().split('=')[0]}: ${size} bytes`);
});

console.log(`\nTotal cookie size: ${totalSize} bytes`);
console.log(`Max recommended: 4096 bytes per cookie`);
console.log(`Total header limit: ~8KB`);

if (totalSize > 8000) {
  console.warn('⚠️ Cookies are too large! This may cause 431 errors.');
  console.log('\nTo fix:');
  console.log('1. Clear cookies: document.cookie.split(";").forEach(c => document.cookie = c.split("=")[0] + "=;expires=Thu, 01 Jan 1970 00:00:00 UTC")');
  console.log('2. Clear localStorage: localStorage.clear()');
  console.log('3. Refresh page');
}
