import React from 'react';import{createRoot}from'react-dom/client';import App from './App';import './style.css';import{ensureSeed}from'./db';import{AuthProvider}from'./context/AuthContext';
ensureSeed().then(()=>createRoot(document.getElementById('root')).render(<AuthProvider><App/></AuthProvider>));
