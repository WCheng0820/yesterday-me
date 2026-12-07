// Paste your Firebase web app config here (Firebase console → Project settings → Your apps → Web).
// While apiKey still starts with "YOUR_", the game runs with local saves only.
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  projectId: 'YOUR_PROJECT',
  storageBucket: 'YOUR_PROJECT.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
};

// Usernames become hidden emails like  name@players.<this domain>  for Email/Password sign-in.
export const USERNAME_DOMAIN = 'yesterday-me.game';
