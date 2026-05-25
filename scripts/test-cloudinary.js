/**
 * Test Cloudinary Connection
 * Run: node scripts/test-cloudinary.js
 */

import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from .env.local
const envPath = path.join(__dirname, '..', '.env.local');
const envContent = fs.readFileSync(envPath, 'utf-8');
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) {
    const key = match[1].trim();
    const value = match[2].trim();
    process.env[key] = value;
  }
});

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

console.log('🔧 Cloudinary Configuration:');
console.log('   Cloud Name:', process.env.CLOUDINARY_CLOUD_NAME);
console.log('   API Key:', process.env.CLOUDINARY_API_KEY?.substring(0, 5) + '...');
console.log('   API Secret:', process.env.CLOUDINARY_API_SECRET ? '✓ Set' : '✗ Missing');
console.log('');

async function testCloudinaryConnection() {
  try {
    console.log('📡 Testing Cloudinary connection...');
    
    // Test 1: Ping API
    const pingResult = await cloudinary.api.ping();
    console.log('✅ Cloudinary API is reachable:', pingResult.status);
    
    // Test 2: Get usage stats
    const usage = await cloudinary.api.usage();
    console.log('✅ Account usage:');
    console.log('   Plan:', usage.plan);
    console.log('   Credits used:', usage.credits?.usage || 0);
    console.log('   Credits limit:', usage.credits?.limit || 'Unlimited');
    console.log('   Storage used:', (usage.storage?.usage / 1024 / 1024).toFixed(2), 'MB');
    console.log('   Bandwidth used:', (usage.bandwidth?.usage / 1024 / 1024).toFixed(2), 'MB');
    
    // Test 3: Create a test image (1x1 pixel PNG)
    console.log('');
    console.log('📤 Testing image upload...');
    
    // Create a simple 1x1 red pixel PNG in base64
    const testImageBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
    
    const uploadResult = await cloudinary.uploader.upload(testImageBase64, {
      folder: 'bolt/test',
      public_id: 'test-upload-' + Date.now(),
      resource_type: 'image',
    });
    
    console.log('✅ Test image uploaded successfully!');
    console.log('   Public ID:', uploadResult.public_id);
    console.log('   URL:', uploadResult.secure_url);
    console.log('   Format:', uploadResult.format);
    console.log('   Size:', uploadResult.bytes, 'bytes');
    
    // Test 4: Delete the test image
    console.log('');
    console.log('🗑️  Cleaning up test image...');
    await cloudinary.uploader.destroy(uploadResult.public_id);
    console.log('✅ Test image deleted successfully!');
    
    console.log('');
    console.log('🎉 All tests passed! Cloudinary is configured correctly.');
    console.log('');
    console.log('📊 Summary:');
    console.log('   ✓ API connection working');
    console.log('   ✓ Upload working');
    console.log('   ✓ Delete working');
    console.log('   ✓ Ready for production use');
    
  } catch (error) {
    console.error('');
    console.error('❌ Cloudinary test failed:');
    console.error('   Error:', error.message);
    
    if (error.error?.message) {
      console.error('   Details:', error.error.message);
    }
    
    console.error('');
    console.error('💡 Troubleshooting:');
    console.error('   1. Check your credentials in .env.local');
    console.error('   2. Verify CLOUDINARY_CLOUD_NAME is correct');
    console.error('   3. Verify CLOUDINARY_API_KEY is correct');
    console.error('   4. Verify CLOUDINARY_API_SECRET is correct');
    console.error('   5. Check https://cloudinary.com/console for correct values');
    
    process.exit(1);
  }
}

// Run test
testCloudinaryConnection();
