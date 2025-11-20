import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, signInWithCustomToken, signInAnonymously } from 'firebase/auth';
import { getFirestore, collection, doc, onSnapshot, setDoc, addDoc, query, deleteDoc } from 'firebase/firestore'; // Removed orderBy
import { PencilIcon, TrashIcon, LinkIcon, QrCodeIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

// --- FIREBASE CONFIG & SETUP ---
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');

let app, auth, db;
let authInitialized = false;
let initialAuthCheckComplete = false;

if (Object.keys(firebaseConfig).length > 0) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    authInitialized = true;
} else {
    console.error("Firebase config not found. Running in mock mode.");
}
// --- END FIREBASE SETUP ---

// Utility for formatting price
const formatPrice = (price) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(price);
};

const Header = ({ user, handleGoogleSignIn, handleSignOut }) => (
    <div className="flex justify-between items-center p-4 bg-white shadow-md rounded-xl mb-6">
        <div className="flex items-center space-x-3">
            <h1 className="text-3xl font-extrabold text-green-600">MenuFlow Admin</h1>
            <p className="text-sm text-gray-500 hidden md:block">Manage your daily specials and menu items.</p>
        </div>
        <div className="flex items-center space-x-4">
            {user && !user.isAnonymous ? (
                <>
                    <div className="text-sm text-gray-600 truncate max-w-xs hidden sm:block">
                        Signed in as: <span className="font-mono text-xs bg-gray-100 p-1 rounded">{user.uid}</span>
                    </div>
                    <button
                        onClick={handleSignOut}
                        className="flex items-center bg-red-500 text-white px-4 py-2 rounded-lg font-semibold hover:bg-red-600 transition duration-300 shadow-md"
                    >
                        Sign Out
                    </button>
                </>
            ) : (
                <button
                    onClick={handleGoogleSignIn}
                    className="flex items-center bg-indigo-600 text-white px-4 py-2 rounded-lg font-semibold hover:bg-indigo-700 transition duration-300 shadow-md"
                >
                    Sign In with Google
                </button>
            )}
        </div>
    </div>
);

const MenuManager = ({ user, db, userId, isAuthReady }) => {
    const [menuItems, setMenuItems] = useState([]);
    const [newItem, setNewItem] = useState({ name: '', description: '', price: 0, category: 'Main' });
    const [isEditing, setIsEditing] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Categories for input form
    const categories = ['Main', 'Starter', 'Dessert', 'Drink', 'Special'];

    // Define the collection path (Public data shared across all admins in this app)
    // The path is structured for public data in this environment.
    const getCollectionPath = () => `/artifacts/${appId}/public/data/menus`;

    // 1. Listen for real-time updates
    useEffect(() => {
        // Only run query if auth is ready AND a non-anonymous user is signed in.
        // If the user is anonymous (the fallback when token is missing), prevent fetching
        // as the security rules for this public path likely require a non-anonymous user.
        if (!isAuthReady || !user || user.isAnonymous || !db) {
            // If the user is present but anonymous, stop loading and wait for proper sign-in.
            if (isAuthReady) setLoading(false);
            return;
        }

        const menuCollectionRef = collection(db, getCollectionPath());
        // Removing orderBy to prevent potential index/permission issues, sorting is done client-side.
        const q = query(menuCollectionRef); 

        const unsubscribe = onSnapshot(q, 
            (snapshot) => {
                const items = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data(),
                    // Ensure price is treated as a number
                    price: doc.data().price ? parseFloat(doc.data().price) : 0 
                }));
                // Client-side sorting by category
                items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
                setMenuItems(items);
                setLoading(false);
                setError(null); // Clear any previous error on successful fetch
            },
            (err) => {
                console.error("Firestore Snapshot Error:", err);
                // The permission error will likely occur here if not signed in properly.
                setError("Failed to fetch menu data. Access denied. Please ensure you are signed in with Google.");
                setLoading(false);
            }
        );

        return () => unsubscribe();
    // Only run when auth state changes to a non-anonymous user
    }, [isAuthReady, user, db]);


    // 2. CRUD Operations
    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setNewItem(prev => ({ 
            ...prev, 
            [name]: name === 'price' ? parseFloat(value) || 0 : value 
        }));
    };

    const handleSave = async (e) => {
        e.preventDefault();
        // Check for non-anonymous user permissions before save
        if (!user || user.isAnonymous || !db) {
            setError("Permission denied. Please sign in with Google to manage the menu.");
            return;
        }

        if (!newItem.name || newItem.price < 0) {
             setError("Name is required and price must be non-negative.");
             return;
        }
        
        setLoading(true);
        try {
            const dataToSave = { 
                ...newItem, 
                price: parseFloat(newItem.price).toFixed(2), // Store price as a fixed-point string
                timestamp: Date.now() 
            };

            if (isEditing) {
                // Update existing document
                const itemRef = doc(db, getCollectionPath(), newItem.id);
                await setDoc(itemRef, dataToSave);
                setIsEditing(false);
            } else {
                // Add new document
                await addDoc(collection(db, getCollectionPath()), dataToSave);
            }
            
            // Reset form
            setNewItem({ name: '', description: '', price: 0, category: 'Main' });
            setError(null);

        } catch (err) {
            console.error("Error saving document:", err);
            setError("Error saving item: " + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleEdit = (item) => {
        setNewItem({ ...item, price: parseFloat(item.price) });
        setIsEditing(true);
        setError(null);
    };

    const handleDelete = async (id) => {
        // Check for non-anonymous user permissions before delete
        if (!user || user.isAnonymous || !db) {
            setError("Permission denied. Please sign in with Google to manage the menu.");
            return;
        }
        
        // Use a custom modal logic instead of window.confirm
        const isConfirmed = window.prompt("Type 'DELETE' to confirm removing this item:");
        if (isConfirmed !== 'DELETE') return;

        setLoading(true);
        try {
            const itemRef = doc(db, getCollectionPath(), id);
            await deleteDoc(itemRef);
            setError(null);
        } catch (err) {
            console.error("Error deleting document:", err);
            setError("Error deleting item: " + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleCancelEdit = () => {
        setIsEditing(false);
        setNewItem({ name: '', description: '', price: 0, category: 'Main' });
        setError(null);
    };

    // UI Feedback for loading/errors
    if (!isAuthReady) {
        return (
            <div className="flex justify-center items-center h-64 text-lg text-gray-500">
                <ArrowPathIcon className="w-6 h-6 animate-spin mr-2"/> Initializing App...
            </div>
        );
    }

    // Check if user is NOT fully authenticated (i.e., not present or is anonymous)
    if (!user || user.isAnonymous) {
        return (
            <div className="flex flex-col items-center justify-center h-64 bg-white rounded-xl shadow-lg p-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-4">Access Denied</h2>
                <p className="text-gray-600 mb-6 font-semibold">
                    This is the Admin Panel. Please <span className="text-indigo-600">Sign In with Google</span> (top right) to manage the menu.
                </p>
                <p className="text-sm text-gray-500">
                    (You are currently signed in anonymously or via token, but full Google Sign-in is required for administrative rights on this public resource.)
                </p>
            </div>
        );
    }
    
    // Group items by category for display
    const groupedItems = menuItems.reduce((acc, item) => {
        acc[item.category] = acc[item.category] || [];
        acc[item.category].push(item);
        return acc;
    }, {});


    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Menu Editor Form - Left Column */}
            <div className="lg:col-span-1 p-6 bg-white rounded-xl shadow-lg h-fit sticky top-24">
                <h2 className="text-2xl font-bold text-gray-800 mb-4 border-b pb-2">
                    {isEditing ? 'Edit Item' : 'Add New Item'}
                </h2>
                
                {error && (
                    <div className="bg-red-100 text-red-700 p-3 rounded-lg mb-4 text-sm">
                        Error: {error}
                    </div>
                )}

                <form onSubmit={handleSave} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Name</label>
                        <input
                            type="text"
                            name="name"
                            value={newItem.name}
                            onChange={handleInputChange}
                            required
                            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 focus:ring-green-500 focus:border-green-500"
                            placeholder="e.g., Spicy Salmon Roll"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Description (Optional)</label>
                        <textarea
                            name="description"
                            value={newItem.description}
                            onChange={handleInputChange}
                            rows="3"
                            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 focus:ring-green-500 focus:border-green-500"
                            placeholder="Brief ingredients or preparation style."
                        ></textarea>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Price ($)</label>
                            <input
                                type="number"
                                name="price"
                                value={newItem.price}
                                onChange={handleInputChange}
                                min="0"
                                step="0.01"
                                required
                                className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 focus:ring-green-500 focus:border-green-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Category</label>
                            <select
                                name="category"
                                value={newItem.category}
                                onChange={handleInputChange}
                                className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 focus:ring-green-500 focus:border-green-500"
                            >
                                {categories.map(cat => (
                                    <option key={cat} value={cat}>{cat}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                    
                    <div className="flex space-x-3">
                        <button
                            type="submit"
                            disabled={loading}
                            className={`w-full py-2 px-4 rounded-lg font-bold text-white transition duration-300 shadow-md ${
                                loading 
                                ? 'bg-green-400 cursor-not-allowed' 
                                : isEditing ? 'bg-yellow-500 hover:bg-yellow-600' : 'bg-green-600 hover:bg-green-700'
                            }`}
                        >
                            {loading ? <ArrowPathIcon className="w-5 h-5 animate-spin mx-auto"/> : isEditing ? 'Update Item' : 'Add Item'}
                        </button>
                        {isEditing && (
                            <button
                                type="button"
                                onClick={handleCancelEdit}
                                className="w-1/3 py-2 px-4 bg-gray-500 text-white rounded-lg font-bold hover:bg-gray-600 transition duration-300"
                            >
                                Cancel
                            </button>
                        )}
                    </div>
                </form>
            </div>

            {/* Menu Display - Right Column */}
            <div className="lg:col-span-2 space-y-8">
                <div className="bg-green-50 p-4 rounded-xl shadow-inner border border-green-200">
                    <h2 className="text-xl font-bold text-green-700 mb-2 flex items-center">
                        <LinkIcon className="w-5 h-5 mr-2"/> Public Menu Link (App ID: {appId})
                    </h2>
                    <p className="text-sm text-green-800">
                        Your live menu data is accessible at the path: 
                        <code className="font-mono text-xs bg-green-100 p-1 rounded-md ml-2 break-all">
                            /artifacts/{appId}/public/data/menus
                        </code>
                    </p>
                    <p className="text-xs text-green-600 mt-2 flex items-center">
                        <QrCodeIcon className="w-4 h-4 mr-1"/> Share this link with your customers via WhatsApp or print a QR code!
                    </p>
                </div>
                
                {loading && (
                    <div className="flex justify-center items-center h-32 text-lg text-gray-500 bg-white rounded-xl shadow-lg">
                        <ArrowPathIcon className="w-6 h-6 animate-spin mr-2"/> Loading Menu...
                    </div>
                )}
                
                {!loading && menuItems.length === 0 && (
                    <div className="text-center p-12 bg-white rounded-xl shadow-lg">
                        <h3 className="text-xl font-semibold text-gray-600">Your Menu is Empty</h3>
                        <p className="text-gray-500 mt-2">Use the form on the left to add your first menu item.</p>
                    </div>
                )}

                {/* Display Menu Items by Category */}
                {Object.keys(groupedItems).map(category => (
                    <div key={category} className="bg-white p-6 rounded-xl shadow-lg">
                        <h3 className="text-2xl font-bold text-gray-800 mb-4 border-b-2 border-gray-200 pb-2">{category}</h3>
                        <ul className="space-y-4">
                            {groupedItems[category].map(item => (
                                <li key={item.id} className="flex justify-between items-center border-b pb-2 last:border-b-0 hover:bg-gray-50 p-2 rounded-lg transition duration-150">
                                    <div className="flex-1 min-w-0 pr-4">
                                        <div className="flex items-baseline space-x-2">
                                            <span className="text-lg font-semibold text-gray-900 truncate">{item.name}</span>
                                            <span className="text-xl font-bold text-green-600">{formatPrice(item.price)}</span>
                                        </div>
                                        <p className="text-sm text-gray-500 mt-0.5 whitespace-normal">{item.description}</p>
                                    </div>
                                    <div className="flex space-x-2">
                                        <button 
                                            onClick={() => handleEdit(item)}
                                            className="p-2 text-blue-500 hover:text-blue-700 bg-blue-50 rounded-full transition"
                                            title="Edit Item"
                                        >
                                            <PencilIcon className="w-5 h-5" />
                                        </button>
                                        <button 
                                            onClick={() => handleDelete(item.id)}
                                            className="p-2 text-red-500 hover:text-red-700 bg-red-50 rounded-full transition"
                                            title="Delete Item"
                                        >
                                            <TrashIcon className="w-5 h-5" />
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default function App() {
    const [user, setUser] = useState(null);
    const [userId, setUserId] = useState(null);
    const [isAuthReady, setIsAuthReady] = useState(false);

    // 1. Initial Authentication and Listener Setup
    useEffect(() => {
        if (!authInitialized) {
            setIsAuthReady(true);
            return;
        }

        const provider = new GoogleAuthProvider();
        
        // Initial anonymous sign-in or custom token sign-in
        const initialAuth = async () => {
             try {
                const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;
                if (initialAuthToken) {
                    await signInWithCustomToken(auth, initialAuthToken);
                } else {
                    await signInAnonymously(auth);
                }
            } catch (error) {
                console.error("Initial auth failed:", error);
            }
        };

        // Set up the listener AFTER initial sign-in attempt
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            setUser(currentUser);
            // Use the UID if available, otherwise a generated ID
            setUserId(currentUser?.uid || crypto.randomUUID());
            setIsAuthReady(true);
            console.log("Auth State Changed. User ID:", currentUser?.uid || 'anonymous');
        });
        
        initialAuth();

        // Cleanup listener on unmount
        return () => unsubscribe();
    }, []);

    const handleGoogleSignIn = async () => {
        if (!authInitialized) {
            // Using a simple message box instead of alert
            console.warn("Firebase not initialized. Cannot sign in.");
            return;
        }
        
        const provider = new GoogleAuthProvider();
        try {
            await signInWithPopup(auth, provider);
        } catch (error) {
            console.error("Google Sign-in Error:", error);
            // The auth/unauthorized-domain error will be logged here.
        }
    };

    const handleSignOut = async () => {
        if (!authInitialized) return;
        try {
            await signOut(auth);
        } catch (error) {
            console.error("Sign-out Error:", error);
        }
    };

    return (
        <div className="min-h-screen bg-gray-100 p-4 sm:p-8">
            <div className="max-w-7xl mx-auto">
                <Header user={user} handleGoogleSignIn={handleGoogleSignIn} handleSignOut={handleSignOut} />
                <MenuManager user={user} db={db} userId={userId} isAuthReady={isAuthReady} />
            </div>
        </div>
    );
}