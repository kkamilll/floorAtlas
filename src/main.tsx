import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/base.css';
import './styles/auth.css';
import './styles/dashboard.css';
import './styles/editor.css';
import { App } from './App';
import { FeedbackProvider } from './components/ui/Feedback';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FeedbackProvider>
      <App />
    </FeedbackProvider>
  </StrictMode>
);
