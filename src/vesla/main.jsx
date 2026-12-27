import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { Navigate, RouterProvider, createBrowserRouter } from 'react-router-dom';
import '@fontsource-variable/montserrat';
import '@fontsource-variable/noto-sans-armenian';
import { loadMenu, store } from './store';
import Layout from './Layout';
import Home from './Home';
import { DishPage, Menu, NotFound } from './pages';
import { OrderPage, SentPage } from './Order';
import './vesla.css';

const router = createBrowserRouter([
  // The staff's part is a file of its own, so customers never download it.
  { path: '/admin', lazy: () => import('./admin/Admin'), HydrateFallback: () => null },
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/menu', element: <Menu /> },
      { path: '/menu/:id', element: <DishPage /> },
      { path: '/sets', element: <Navigate to="/menu#sets" replace /> },
      { path: '/order', element: <OrderPage /> },
      { path: '/order/:id', element: <SentPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

loadMenu();
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  </StrictMode>,
);
