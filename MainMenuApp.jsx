export default function MainMenuApp() {
    const [firebaseInstances, setFirebaseInstances] = useState({
        db: null,
        auth: null,
        userId: null,
        isAuthReady: false,
    });

    const [menuItems, setMenuItems] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isMenuStale, setMenuStale] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        initializeFirebase(setFirebaseInstances, setError);
    }, []);

    const isAdmin = !!initialAuthToken; // true when owner logs in

    if (!firebaseInstances.isAuthReady) {
        return <div className="p-8 text-center">Loading...</div>;
    }

    return isAdmin ? (
        <AdminDashboard
            firebaseInstances={firebaseInstances}
            menuItems={menuItems}
            isMenuStale={isMenuStale}
            isLoading={isLoading}
            onAddItem={(item) => {
                setMenuItems(prev => [...prev, item]);
                setMenuStale(true);
            }}
            onRemoveItem={(id) => {
                setMenuItems(prev => prev.filter(i => i.id !== id));
                setMenuStale(true);
            }}
            onPublish={() =>
                saveMenuToFirestore(
                    firebaseInstances.db,
                    menuItems,
                    setIsLoading,
                    setMenuStale,
                    firebaseInstances.userId
                )
            }
        />
    ) : (
        <CustomerMenu 
            menuItems={menuItems}
            isLoading={isLoading}
        />
    );
}
