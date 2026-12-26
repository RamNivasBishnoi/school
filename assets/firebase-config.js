// VidyaTrack Web Portal Configuration
// Connects directly to the exact same Firebase project & RTDB as the VidyaTrack Android App.
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBUgP66NLvcy4JmrTAwf1vfyj8H0Py2GSk",
  authDomain: "vidya-track-app.firebaseapp.com",
  databaseURL: "https://vidya-track-app-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vidya-track-app",
  storageBucket: "vidya-track-app.firebasestorage.app",
  messagingSenderId: "776074709968",
  appId: "1:776074709968:web:vidyatrackwebportal"
};

export const PRIMARY_RTDB_URL = "https://vidya-track-app-default-rtdb.asia-southeast1.firebasedatabase.app";

// Secondary Firebase Project (vidhya-track-app) for Dual Firebase Failover & Weekly Auto-Switch
export const SECONDARY_FIREBASE_CONFIG = {
  apiKey: "AIzaSyDmGl25VHztfTsXOW6fUDgGsNpCkZb8qW0",
  authDomain: "vidhya-track-app.firebaseapp.com",
  databaseURL: "https://vidhya-track-app-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vidhya-track-app",
  storageBucket: "vidhya-track-app.firebasestorage.app",
  messagingSenderId: "708359041183",
  appId: "1:708359041183:android:ceb1e7d69c07b114b332aa",
  webClientId: "708359041183-f968nfo4b2vjd5opjssifrh2bavkhpk0.apps.googleusercontent.com"
};

export const SECONDARY_RTDB_URL = "https://vidhya-track-app-default-rtdb.asia-southeast1.firebasedatabase.app";

// Direct Board Exam Results Web Portal (same as BoardResultsScreen.kt — NO verification module)
export const BOARD_RESULTS_URL = "https://itsmeramtheboss.github.io/RBSE/";

// Latest Android APK Metadata & Direct Download URLs (same as AppUpdateManager.kt)
export const ANDROID_APK_METADATA_URL =
  "https://dl.dropboxusercontent.com/scl/fi/v31jvrk20hyvqcplt9g79/output-metadata.json?rlkey=t7n8w1rv2m6bs5lnxtr4j8sjo&st=0zgjeo5t";

export const ANDROID_APK_DOWNLOAD_URL =
  "https://dl.dropboxusercontent.com/scl/fi/zm6mu1mz3sra6k2gt1zlb/app-debug.apk?rlkey=ztq0ail04ir8ifckwmg1g8axl&st=0x166qwr";

export const RESULT_VERIFICATION_RTDB_URL =
  "https://raj-school-management-systm-default-rtdb.asia-southeast1.firebasedatabase.app";
export const RESULT_VERIFICATION_ROOT = "ResultVerification";

// 2011 Census Village GeoJSON GitHub Repository (district-wise files <= 5MB)
export const RAJASTHAN_2011_GEOJSON_BASE =
  "https://raw.githubusercontent.com/itsmeramtheboss/Rajasthan/main";
export const RAJASTHAN_2011_TREE_API =
  "https://api.github.com/repos/itsmeramtheboss/Rajasthan/git/trees/main?recursive=1";

export const FALLBACK_APK_VERSION = "v2.8.190";
export const FALLBACK_APK_CODE = 451;
