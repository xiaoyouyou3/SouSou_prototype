'use client';
import { useFirebase } from '@/firebase/provider';
import { FirebaseStorage } from 'firebase/storage';

/** Hook to access Firebase Storage instance. */
export const useStorage = (): FirebaseStorage => {
  const { storage } = useFirebase();
  return storage;
};
