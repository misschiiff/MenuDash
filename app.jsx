// App.jsx
import { BrowserRouter, Routes, Route, useNavigate } from "react-router-dom";
import { useState } from "react";

import Login from "./login.jsx";
import MainMenuApp from "./MainMenuApp"; // your long code file

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

function AppRoutes() {
  const navigate = useNavigate();
  const [loggedIn, setLoggedIn] = useState(false);

  const handleLoginSuccess = () => {
    setLoggedIn(true);
    navigate("/dashboard");
  };

  return (
    <Routes>
      <Route path="/" element={<Login onSuccessLogin={handleLoginSuccess} />} />
      <Route path="/dashboard" element={<MainMenuApp />} />
    </Routes>
  );
}

export default App;
