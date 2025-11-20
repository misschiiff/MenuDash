

    // Import Firebase SDKs
    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
    import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

    // Your Firebase config
    const firebaseConfig = { 
        apiKey: "AIzaSyAan6NyYqtokSawpsxtmckiXcJykdCqm30",
        authDomain: "menuflow-b8eaa.firebaseapp.com",
        projectId: "menuflow-b8eaa",
        storageBucket: "menuflow-b8eaa.firebasestorage.app",
        messagingSenderId: "65528344826",
        appId: "1:65528344826:web:c45a4d15e3134fd15c9943",
        measurementId: "G-XLLTLZJBDC"
    };

    // Initialize Firebase
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);

    // Export globally
    window.auth = auth;

