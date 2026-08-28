// Firebase init + shared handles (modular v10 SDK via CDN ESM).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut,
  onAuthStateChanged, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc,
  collection, collectionGroup, query, where, orderBy, limit,
  getDocs, onSnapshot, serverTimestamp, enableIndexedDbPersistence
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyA-4joolIlylwkIj6kbi7N32T7kdYxAnlQ",
  authDomain: "mindready-asiad-2026.firebaseapp.com",
  projectId: "mindready-asiad-2026",
  storageBucket: "mindready-asiad-2026.firebasestorage.app",
  messagingSenderId: "817790651404",
  appId: "1:817790651404:web:ef5db0351e05ee86157229",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

setPersistence(auth, browserLocalPersistence).catch(() => {});
enableIndexedDbPersistence(db).catch(() => {}); // offline cache; ignore multi-tab errors

export const google = new GoogleAuthProvider();
google.setCustomParameters({ prompt: "select_account" });

export {
  signInWithPopup, signOut, onAuthStateChanged,
  doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc,
  collection, collectionGroup, query, where, orderBy, limit,
  getDocs, onSnapshot, serverTimestamp,
};
