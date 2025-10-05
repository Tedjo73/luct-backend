// backend/fix-all-passwords.js
// This generates correct password hashes and updates ALL users

const mysql = require('mysql2');
const bcrypt = require('bcryptjs');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'luct_reporting'
});

async function fixAllPasswords() {
  console.log('🔧 Fixing all user passwords...\n');
  
  const password = 'password123';
  console.log('Generating hash for password:', password);
  
  // Generate ONE hash to use for all users
  const hash = await bcrypt.hash(password, 10);
  console.log('Generated hash:', hash);
  console.log('Hash length:', hash.length);
  console.log('\n---\n');
  
  db.connect((err) => {
    if (err) {
      console.error('❌ Database connection failed:', err);
      process.exit(1);
    }
    
    console.log('✅ Connected to database\n');
    
    // Get all users first
    db.query('SELECT * FROM users', async (err, users) => {
      if (err) {
        console.error('❌ Query failed:', err);
        db.end();
        process.exit(1);
      }
      
      console.log('📊 Found', users.length, 'users\n');
      
      // Update each user
      let updated = 0;
      
      for (const user of users) {
        await new Promise((resolve, reject) => {
          db.query(
            'UPDATE users SET password = ? WHERE id = ?',
            [hash, user.id],
            (err, result) => {
              if (err) {
                console.error(`❌ Failed to update ${user.email}:`, err);
                reject(err);
              } else {
                console.log(`✅ Updated: ${user.email} (${user.role})`);
                updated++;
                resolve();
              }
            }
          );
        });
      }
      
      console.log('\n' + '='.repeat(50));
      console.log(`✅ Successfully updated ${updated} users!`);
      console.log('='.repeat(50));
      
      // Verify all users
      console.log('\n🔍 Verifying all passwords...\n');
      
      db.query('SELECT * FROM users', async (err, users) => {
        if (err) {
          console.error('❌ Verification query failed:', err);
          db.end();
          process.exit(1);
        }
        
        for (const user of users) {
          const isValid = await bcrypt.compare(password, user.password);
          const status = isValid ? '✅' : '❌';
          console.log(`${status} ${user.email} (${user.role}) - Password: ${isValid ? 'WORKS' : 'BROKEN'}`);
        }
        
        console.log('\n' + '='.repeat(50));
        console.log('🎉 All users now have password: password123');
        console.log('='.repeat(50));
        console.log('\nYou can now login as:');
        console.log('  • lecturer@luct.ac.ls / password123 / Lecturer');
        console.log('  • prl@luct.ac.ls / password123 / Principal Lecturer');
        console.log('  • pl@luct.ac.ls / password123 / Program Leader');
        console.log('  • student@luct.ac.ls / password123 / Student');
        
        db.end();
      });
    });
  });
}

fixAllPasswords().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});