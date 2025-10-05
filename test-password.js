const bcrypt = require('bcryptjs');

// The hash from your database
const hash = '$2a$10$YQ3HZ9Z6hGqzKQN5p5rN.OuJPvz3uXKJ5fUHQJ3PYQ9tH5pzTKZ3G';

// Test password
const password = 'password123';

bcrypt.compare(password, hash).then(result => {
  if (result) {
    console.log('✅ Password MATCHES! Login should work.');
  } else {
    console.log('❌ Password DOES NOT MATCH! Need new hash.');
  }
});