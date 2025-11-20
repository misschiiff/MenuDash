import { signOut } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
    import "./firebase-auth.js";

    auth.onAuthStateChanged((user) => {
        if (!user) window.location.href = "login.html";
    });

    function logout() {
        signOut(auth).then(() => window.location.href = "login.html");
    }

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously } from 'firebase/auth';
import { getFirestore, doc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';

// --- Global Firebase & Auth Variables (Provided by Canvas Environment) ---
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

// Firestore path definitions
const PUBLIC_MENU_COLLECTION = `artifacts/${appId}/public/data/menus`;
const DAILY_MENU_DOC_ID = 'daily_menu';

// ---------------------------------------------------------------------
// 1. Firebase Initialization and Authentication
// ---------------------------------------------------------------------

/**
 * Initializes Firebase and attempts to sign in using the custom token.
 * Fallbacks to anonymous sign-in if no custom token is provided.
 */
const initializeFirebase = async (setInstances, setError) => {
    try {
        const app = initializeApp(firebaseConfig);
        const auth = getAuth(app);
        const db = getFirestore(app);

        let userCredential;
        if (initialAuthToken) {
            // Attempt admin sign-in
            userCredential = await signInWithCustomToken(auth, initialAuthToken);
        } else {
            // Anonymous sign-in for read-only customer access
            userCredential = await signInAnonymously(auth);
        }
        
        setInstances({ 
            db, 
            auth, 
            userId: userCredential.user.uid,
            isAuthReady: true 
        });
    } catch (e) {
        console.error("Error during Firebase initialization or sign-in:", e);
        setError('Failed to initialize app or authenticate.');
        setInstances(prev => ({ 
            ...prev,
            isAuthReady: true // Still ready, but failed auth
        }));
    }
};

const listenForMenuUpdates = (db, setMenuItems, setIsLoading, setError) => {
    if (!db) return;

    const menuDocRef = doc(db, PUBLIC_MENU_COLLECTION, DAILY_MENU_DOC_ID);

    // Set up real-time listener for the menu document
    const unsubscribe = onSnapshot(menuDocRef, (docSnapshot) => {
        setIsLoading(false);
        if (docSnapshot.exists()) {
            const data = docSnapshot.data();
            setMenuItems(data.items || []);
        } else {
            setMenuItems([]);
        }
    }, (e) => {
        console.error("Error listening to menu updates:", e);
        setError('Failed to fetch real-time menu data.');
        setIsLoading(false);
    });

    return unsubscribe;
};

/**
 * Saves the current state of menuItems to Firestore.
 */
const saveMenuToFirestore = async (db, menuItems, setIsLoading, setMenuStale, userId) => {
    if (!db) {
        // Use a custom UI alert instead of the browser's native alert
        console.error('Database not initialized. Cannot save.');
        return;
    }

    try {
        setIsLoading(true);
        const menuDocRef = doc(db, PUBLIC_MENU_COLLECTION, DAILY_MENU_DOC_ID);
        await setDoc(menuDocRef, {
            items: menuItems,
            lastUpdated: serverTimestamp(),
            adminUserId: userId
        });
        setIsLoading(false);
        setMenuStale(false);
        // Note: In a real app, this would be a UI notification, not an alert.
        console.log('Menu saved and published successfully!'); 
    } catch (e) {
        console.error('Error saving menu:', e);
        setIsLoading(false);
        // Note: In a real app, this would be a UI notification, not an alert.
        console.error('Failed to publish menu. Check console for details.');
    }
};


// ---------------------------------------------------------------------
// 2. Components
// ---------------------------------------------------------------------

const ItemForm = ({ onAddItem }) => {
    // Categories allow the menu to be used for food, drinks, or other products
    const categories = ['Appetizer', 'Main Course', 'Dessert', 'Drink', 'Other Item', 'Special Offer'];
    const [name, setName] = useState('');
    const [price, setPrice] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState(categories[0]);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!name || !price) return;

        const newItem = {
            id: Date.now().toString(),
            name: name.trim(),
            price: parseFloat(price).toFixed(2),
            description: description.trim(),
            category,
        };
        onAddItem(newItem);
        
        // Reset form
        setName('');
        setPrice('');
        setDescription('');
        setCategory(categories[0]);
    };

    return (
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl shadow-lg mb-6">
            <h3 className="text-xl font-bold mb-4 text-gray-800">Add New Item</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                    type="text"
                    placeholder="Item Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 transition duration-150 col-span-1 md:col-span-2"
                />
                <input
                    type="number"
                    step="0.01"
                    placeholder="Price (e.g., 12.50)"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    required
                    className="p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 transition duration-150"
                />
            </div>
            
            <textarea
                placeholder="Short Description (Optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg mt-4 focus:ring-2 focus:ring-green-500 transition duration-150"
            />

            <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg mt-4 bg-white focus:ring-2 focus:ring-green-500 transition duration-150"
                required
            >
                {categories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                ))}
            </select>

            <button
                type="submit"
                className="w-full mt-4 p-3 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition duration-200 shadow-md"
            >
                Add Item to Draft Menu
            </button>
        </form>
    );
};

// Admin View Component
const AdminDashboard = ({ firebaseInstances, menuItems, isMenuStale, isLoading, onAddItem, onRemoveItem, onPublish }) => {
    const categories = ['Appetizer', 'Main Course', 'Dessert', 'Drink', 'Other Item', 'Special Offer'];

    const groupedItems = useMemo(() => {
        return categories.reduce((acc, cat) => {
            acc[cat] = menuItems.filter(item => item.category === cat);
            return acc;
        }, {});
    }, [menuItems]);


    return (
        <div className="w-full max-w-4xl mx-auto p-4 md:p-8 bg-gray-100 min-h-screen">
            <h1 className="text-3xl font-extrabold text-green-700 mb-6">🍽️ Menu Admin Dashboard</h1>
            <p className="text-sm text-gray-500 mb-4">Admin Console (User ID: {firebaseInstances.userId?.substring(0, 8)}...)</p>

            <div className="flex flex-col sm:flex-row justify-between items-center bg-yellow-100 border-l-4 border-yellow-500 text-yellow-700 p-4 mb-6 rounded-lg shadow-md">
                <p className="font-semibold text-lg mb-2 sm:mb-0">
                    {isMenuStale ? '⚠️ Draft Changes Pending.' : '✅ Menu is currently published.'}
                </p>
                <button
                    onClick={onPublish}
                    disabled={!isMenuStale || isLoading}
                    className={`px-6 py-3 font-bold rounded-lg transition duration-200 shadow-lg ${
                        isMenuStale
                        ? 'bg-red-500 text-white hover:bg-red-600'
                        : 'bg-gray-300 text-gray-600 cursor-not-allowed'
                    }`}
                >
                    {isLoading ? 'Publishing...' : 'Publish Menu Update'}
                </button>
            </div>

            <ItemForm onAddItem={onAddItem} />

            <div className="bg-white p-6 rounded-xl shadow-lg">
                <h2 className="text-2xl font-bold mb-4 text-gray-800">Current Draft Menu ({menuItems.length} Items)</h2>

                {categories.map(cat => (
                    groupedItems[cat].length > 0 && (
                        <div key={cat} className="mb-6">
                            <h3 className="text-xl font-semibold text-green-600 border-b pb-2 mb-3 mt-4">{cat}</h3>
                            {groupedItems[cat].map(item => (
                                <div key={item.id} className="flex items-start justify-between p-3 border-b last:border-b-0 hover:bg-gray-50 transition duration-100 rounded-lg">
                                    <div className="flex-grow">
                                        <p className="text-lg font-medium text-gray-800">{item.name}</p>
                                        {item.description && <p className="text-sm text-gray-500 italic">{item.description}</p>}
                                        <p className="text-base font-bold text-green-700 mt-1">${item.price}</p>
                                    </div>
                                    <button
                                        onClick={() => onRemoveItem(item.id)}
                                        className="ml-4 p-2 text-sm bg-red-100 text-red-600 rounded-full hover:bg-red-200 transition duration-150"
                                        title="Remove Item"
                                    >
                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.725-1.447A1 1 0 0011 2H9zM7 6h6v10H7V6z" clipRule="evenodd"></path></svg>
                                    </button>
                                </div>
                            ))}
                        </div>
                    )
                ))}
                {menuItems.length === 0 && (
                    <p className="text-center text-gray-500 p-4">Your menu is empty. Add items above!</p>
                )}
            </div>
        </div>
    );
};

// Component for the Customer to view and share the menu
const CustomerMenu = ({ menuItems, isLoading }) => {
    const categories = ['Appetizer', 'Main Course', 'Dessert', 'Drink', 'Other Item', 'Special Offer'];
    const currentUrl = window.location.href.split('?')[0]; // Base URL for sharing

    const groupedItems = useMemo(() => {
        return categories.reduce((acc, cat) => {
            acc[cat] = menuItems.filter(item => item.category === cat);
            return acc;
        }, {});
    }, [menuItems]);

    const handleShare = () => {
        let shareText = "🔥 Today's Menu: Gemini Kitchen 🔥\n\n";
        
        categories.forEach(cat => {
            const items = groupedItems[cat];
            if (items.length > 0) {
                shareText += `--- ${cat} ---\n`;
                items.forEach(item => {
                    shareText += `• ${item.name} ($${item.price})\n`;
                    if (item.description) {
                        shareText += `  > ${item.description}\n`;
                    }
                });
                shareText += '\n';
            }
        });

        shareText += `🔗 View the live menu and place an order: ${currentUrl}`;
        
        const encodedText = encodeURIComponent(shareText);
        const waLink = `https://wa.me/?text=${encodedText}`;

        window.open(waLink, '_blank');
    };

    const handleDownloadPDF = () => {
        // Use browser's print-to-PDF feature. Requires clean print CSS.
        window.print();
    };

    const handleDownloadJPEG = () => {
        // We simulate the export functionality as full HTML-to-image conversion is too complex here.
        const menuTitle = "Gemini_Kitchen_Menu.jpg";
        console.log(`JPEG Download Simulated: You would typically download an image file named "${menuTitle}" here.`);
    };

    return (
        <div className="w-full max-w-4xl mx-auto p-4 md:p-8 bg-gray-50 min-h-screen">
            <style>
                {`
                /* CSS for Print View (PDF Generation) */
                @media print {
                    body {
                        background-color: #fff !important;
                    }
                    /* Hide everything not in the menu-export-area */
                    #app > div > :not(.menu-export-area) { 
                        display: none !important;
                    }
                    .menu-export-area {
                        display: block !important;
                        width: 100% !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        box-shadow: none !important;
                    }
                    .no-print {
                        display: none !important;
                    }
                }
                `}
            </style>
            
            <div className="menu-export-area bg-white p-6 rounded-xl shadow-2xl">
                <div className="text-center mb-6 border-b pb-4">
                    <h1 className="text-4xl font-extrabold text-gray-800 tracking-tight">Gemini Kitchen</h1>
                    <p className="text-xl font-medium text-green-600 mt-1">Today's Daily Menu</p>
                    <p className="text-sm text-gray-500 mt-2">
                        Browse and share our fresh selections.
                    </p>
                </div>

                {isLoading ? (
                    <div className="text-center p-8 text-gray-500">Loading today's menu...</div>
                ) : (
                    <div className="border border-gray-200 rounded-xl p-4 md:p-6 shadow-inner">
                        {menuItems.length === 0 ? (
                            <p className="text-center text-gray-500 p-10 bg-gray-50 rounded-lg">
                                Menu is currently empty. Please check back later!
                            </p>
                        ) : (
                            categories.map(cat => {
                                const items = groupedItems[cat];
                                return items.length > 0 && (
                                    <div key={cat} className="mb-6">
                                        <h2 className="text-2xl font-bold text-green-700 border-b-2 border-green-200 pb-2 mb-4">{cat}</h2>
                                        <div className="space-y-4">
                                            {items.map(item => (
                                                <div key={item.id} className="p-4 bg-gray-50 rounded-lg shadow-sm border border-gray-100">
                                                    <div className="flex justify-between items-start">
                                                        <p className="text-xl font-semibold text-gray-800">{item.name}</p>
                                                        <p className="text-xl font-extrabold text-green-600">${item.price}</p>
                                                    </div>
                                                    {item.description && <p className="text-sm text-gray-500 mt-1">{item.description}</p>}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}
            </div>

            {/* Interactive/Download Buttons (Hidden in print mode) */}
            <div className="no-print mt-6 p-4 bg-white rounded-xl shadow-md border border-gray-100">
                <h3 className="text-lg font-bold text-gray-700 mb-3">Share & Download Options</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <button 
                        onClick={handleShare}
                        className="p-3 flex items-center justify-center bg-green-500 text-white font-bold rounded-lg hover:bg-green-600 transition duration-200 shadow-lg"
                    >
                        <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12.001 2.001C6.486 2.001 2 6.486 2 12.001c0 5.163 3.782 9.444 8.706 9.997l.07.002h2.449c4.924-.553 8.706-4.834 8.706-9.999 0-5.515-4.486-10-10-10zm4.562 14.88c-.64.908-1.528 1.432-2.33 1.432-1.077 0-2.327-.552-3.79-1.956-.513-.505-.98-1.144-1.393-1.87-.27-.47-.193-1.04.183-1.343l.797-.648c.328-.266.797-.247 1.107.042l1.624 1.55c.29.277.72.33 1.05.132l1.795-1.077c.33-.198.74-.15 1.01.12l.745.72c.328.316.35.845.06 1.258zM12 4c4.418 0 8 3.582 8 8s-3.582 8-8 8-8-3.582-8-8 3.582-8 8-8z"/></svg>
                        Share on WhatsApp
                    </button>
                    <button 
                        onClick={handleDownloadPDF}
                        className="p-3 flex items-center justify-center bg-blue-500 text-white font-bold rounded-lg hover:bg-blue-600 transition duration-200 shadow-lg"
                    >
                        <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path fillRule="evenodd" d="M5 2a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7.414A2 2 0 0015.414 6L12 2.586A2 2 0 0010.586 2H5zm2 8a1 1 0 011-1h6a1 1 0 110 2H8a1 1 0 01-1-1zm0 3a1 1 0 011-1h6a1 1 0 110 2H8a1 1 0 01-1-1zm0 3a1 1 0 011-1h6a1 1 0 110 2H8a1 1 0 01-1-1z" clipRule="evenodd"></path></svg>
                        Download PDF
                    </button>
                    <button 
                        onClick={handleDownloadJPEG}
                        className="p-3 flex items-center justify-center bg-purple-500 text-white font-bold rounded-lg hover:bg-purple-600 transition duration-200 shadow-lg"
                    >
                        <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z"></path></svg>
                        Download JPEG
                    </button>
                </div>
            </div>
        </div>
    );
};


// ---------------------------------------------------------------------
// 3. Main Application Component
// ---------------------------------------------------------------------

export default function App() {
    // 1. Local State Management (Replacing Signals)
    const [firebaseInstances, setFirebaseInstances] = useState({ db: null, auth: null, userId: null, isAuthReady: false });
    const [menuItems, setMenuItems] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isMenuStale, setIsMenuStale] = useState(false);

    // 2. Initialization and Auth Listener
    useEffect(() => {
        initializeFirebase(setFirebaseInstances, setError);
    }, []);

    // 3. Firestore Listener
    useEffect(() => {
        let unsubscribe;
        if (firebaseInstances.isAuthReady && firebaseInstances.db) {
            unsubscribe = listenForMenuUpdates(firebaseInstances.db, setMenuItems, setIsLoading, setError);
        }
        return () => {
            if (unsubscribe) unsubscribe();
        };
    }, [firebaseInstances.isAuthReady, firebaseInstances.db, setMenuItems, setIsLoading, setError]);

    const isAdmin = initialAuthToken && firebaseInstances.auth?.currentUser?.isAnonymous === false;

    // 4. CRUD Callbacks
    const handleAddItem = useCallback((newItem) => {
        setMenuItems(prevItems => [...prevItems, newItem]);
        setIsMenuStale(true);
    }, []);

    const handleRemoveItem = useCallback((itemId) => {
        setMenuItems(prevItems => prevItems.filter(item => item.id !== itemId));
        setIsMenuStale(true);
    }, []);

    const handlePublish = useCallback(async () => {
        await saveMenuToFirestore(firebaseInstances.db, menuItems, setIsLoading, setIsMenuStale, firebaseInstances.userId);
    }, [firebaseInstances.db, menuItems, firebaseInstances.userId]);

    if (!firebaseInstances.isAuthReady) {
        return (
            <div className="flex flex-col items-center justify-center h-screen bg-gray-50">
                <p className="text-xl text-gray-600">Setting up application...</p>
                <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-green-500 mt-4"></div>
            </div>
        );
    }
    
    if (error) {
        return (
            <div className="flex flex-col items-center justify-center h-screen bg-red-50 p-4">
                <h1 className="text-2xl text-red-700 font-bold mb-4">Initialization Error</h1>
                <p className="text-red-600 text-center">{error}</p>
            </div>
        );
    }

    return (
        <div className="bg-gray-50 min-h-screen">
            {isAdmin ? (
                <AdminDashboard 
                    firebaseInstances={firebaseInstances}
                    menuItems={menuItems}
                    isMenuStale={isMenuStale}
                    isLoading={isLoading}
                    onAddItem={handleAddItem}
                    onRemoveItem={handleRemoveItem}
                    onPublish={handlePublish}
                />
            ) : (
                <CustomerMenu menuItems={menuItems} isLoading={isLoading} />
            )}
        </div>
    );
}