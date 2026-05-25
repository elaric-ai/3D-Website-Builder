/**
 * Test script for email configuration
 * Run with: npx tsx scripts/test-email.ts
 */

import { sendEmail, testEmailConfig, generateVerificationCode } from '../app/lib/.server/email/mailer';
import { generateWaitlistInviteEmail } from '../app/lib/.server/email/templates/waitlist-invite';

async function testEmail() {
  console.log('🧪 Testing Email Configuration...\n');

  // Test 1: Verify SMTP configuration
  console.log('1️⃣ Testing SMTP connection...');
  const configValid = await testEmailConfig();
  
  if (!configValid) {
    console.error('❌ SMTP configuration failed!');
    console.log('\nPlease check:');
    console.log('- Gmail credentials in app/lib/.server/email/mailer.ts');
    console.log('- App password is correct (not regular password)');
    console.log('- Gmail "Less secure app access" settings');
    process.exit(1);
  }
  
  console.log('✅ SMTP configuration valid!\n');

  // Test 2: Generate verification code
  console.log('2️⃣ Generating verification code...');
  const code = generateVerificationCode();
  console.log(`✅ Generated code: ${code}\n`);

  // Test 3: Generate email template
  console.log('3️⃣ Generating email template...');
  const emailContent = generateWaitlistInviteEmail({
    email: 'test@example.com',
    verificationCode: code,
    verificationUrl: 'http://localhost:3000/auth/verify?code=' + code,
  });
  console.log('✅ Email template generated!\n');

  // Test 4: Send test email (optional - uncomment to send)
  /*
  console.log('4️⃣ Sending test email...');
  const sent = await sendEmail({
    to: 'your-test-email@example.com', // Change this to your email
    subject: '🧪 Test Email - Elaric AI Waitlist',
    html: emailContent.html,
    text: emailContent.text,
  });
  
  if (sent) {
    console.log('✅ Test email sent successfully!');
    console.log('Check your inbox for the test email.');
  } else {
    console.error('❌ Failed to send test email');
  }
  */

  console.log('\n✨ All tests passed!');
  console.log('\nTo send a real test email:');
  console.log('1. Uncomment the "Test 4" section in this script');
  console.log('2. Change the recipient email to your own');
  console.log('3. Run the script again: npx tsx scripts/test-email.ts');
}

testEmail().catch(console.error);
