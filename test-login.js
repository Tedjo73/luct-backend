// backend/test-login.js
// This script tests if the password hash in database is correct

const mysql = require('mysql2');
const bcrypt = require('bcryptjs');

// Database connection
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'luct_reporting'
});

async function testLogin() {
  console.log('🔍 Testing Login System...\n');
  
  // Test credentials
  const testEmail = 'lecturer@luct.ac.ls';
  const testPassword = 'password123';
  const testRole = 'lecturer';
  
  console.log('Test Credentials:');
  console.log('  Email:', testEmail);
  console.log('  Password:', testPassword);
  console.log('  Role:', testRole);
  console.log('\n---\n');
  
  // Connect to database
  db.connect((err) => {
    if (err) {
      console.error('❌ Database connection failed:', err.message);
      process.exit(1);
    }
    console.log('✅ Connected to database\n');
    
    // Get user from database
    db.query(
      'SELECT * FROM users WHERE email = ? AND role = ?',
      [testEmail, testRole],
      async (err, results) => {
        if (err) {
          console.error('❌ Query failed:', err.message);
          db.end();
          process.exit(1);
        }
        
        console.log('📊 Query Results:');
        console.log('  Users found:', results.length);
        
        if (results.length === 0) {
          console.log('\n❌ No user found with that email and role!');
          console.log('\n💡 Check if user exists:');
          console.log('   Run in phpMyAdmin:');
          console.log('   SELECT * FROM users WHERE email = "lecturer@luct.ac.ls";');
          db.end();
          process.exit(1);
        }
        
        const user = results[0];
        console.log('\n✅ User found!');
        console.log('  ID:', user.id);
        console.log('  Name:', user.name);
        console.log('  Email:', user.email);
        console.log('  Role:', user.role);
        console.log('\n🔑 Password Hash Info:');
        console.log('  Hash from DB:', user.password);
        console.log('  Hash length:', user.password.length);
        console.log('  Hash starts with:', user.password.substring(0, 7));
        
        // Test password
        console.log('\n🔐 Testing password...');
        
        try {
          const isValid = await bcrypt.compare(testPassword, user.password);
          
          console.log('\n' + '='.repeat(50));
          if (isValid) {
            console.log('✅ ✅ ✅ PASSWORD MATCHES! ✅ ✅ ✅');
            console.log('='.repeat(50));
            console.log('\n🎉 Login should work!');
            console.log('\nYou can login with:');
            console.log('  Email: lecturer@luct.ac.ls');
            console.log('  Password: password123');
            console.log('  Role: Lecturer');
          } else {
            console.log('❌ ❌ ❌ PASSWORD DOES NOT MATCH! ❌ ❌ ❌');
            console.log('='.repeat(50));
            console.log('\n🔧 FIX NEEDED: The password hash in database is wrong!');
            console.log('\n📝 Run this SQL in phpMyAdmin to fix:\n');
            
            // Generate correct hash
            const correctHash = await bcrypt.hash(testPassword, 10);
            console.log('USE luct_reporting;');
            console.log(`UPDATE users SET password = '${correctHash}' WHERE email = 'lecturer@luct.ac.ls';`);
            console.log('SELECT * FROM users WHERE email = "lecturer@luct.ac.ls";\n');
          }
        } catch (error) {
          console.error('\n❌ Error testing password:', error.message);
        }
        
        db.end();
      }
    );
  });
}

// Run test
testLogin();