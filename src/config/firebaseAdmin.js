import { initializeApp, cert } from "firebase-admin/app";

// configs
import { getAuth } from "firebase-admin/auth";

const firebaseAdmin = initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  }),
});

export const firebaseAdminAuth = getAuth(firebaseAdmin);

export default firebaseAdmin;