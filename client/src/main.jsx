import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import { AuthProvider } from './auth.jsx';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import 'antd/dist/reset.css';
import './styles.css';

const theme = {
  token: {
    colorPrimary: '#d4ad4a',
    colorLink: '#c9a84c',
    borderRadius: 8,
    fontFamily: "'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, Roboto, 'Noto Sans Ethiopic', sans-serif",
    colorBgContainer: '#ffffff',
    colorBgLayout: '#f5f4ef',
    colorBorder: '#e8e6df',
    colorTextBase: '#1a1a14',
  },
  components: {
    Menu: {
      darkItemBg: '#14130f',
      darkSubMenuItemBg: '#14130f',
      darkItemSelectedBg: '#d4ad4a',
      darkItemSelectedColor: '#14130f',
      darkItemHoverBg: 'rgba(212,173,74,0.12)',
      darkItemHoverColor: '#ffffff',
      darkItemColor: 'rgba(255,255,255,0.68)',
      itemHeight: 36,
      itemBorderRadius: 8,
      itemMarginInline: 12,
      iconSize: 15,
    },
    Card: { borderRadiusLG: 12, paddingLG: 20 },
    Button: { borderRadius: 8, fontWeight: 600 },
    Table: { borderRadiusLG: 12, headerBg: '#f5f4ef' },
    Select: { borderRadius: 8 },
    Input: { borderRadius: 8 },
  },
};

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ConfigProvider theme={theme}>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </ConfigProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
