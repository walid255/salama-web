import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import {
  INITIAL_PRODUCTS,
  INITIAL_ZONES,
  INITIAL_FAQS,
  INITIAL_SITE_CONTENT
} from '../data/initialData';
import { api } from '../utils/adminApi';
import { fillBlankPageImages, fillBlankProductImages } from '../utils/media';

const AppContext = createContext();

// Last published content, kept so returning visitors don't see the defaults flash first.
const CACHE_KEY = 'salama_published_v1';
// Before edits were published through the server, they were saved under these keys.
const OLD_DRAFT_KEYS = {
  siteContent: 'salama_cms_content_v1',
  products: 'salama_cms_products_v1',
  zones: 'salama_cms_zones_v1',
  faqs: 'salama_cms_faqs_v1'
};
// Set by the release that refilled the blank picture fields an earlier one had saved.
// With it set, a blank picture is one an admin cleared on purpose.
const IMAGES_RESTORED_KEY = 'salama_cms_images_restored_v1';
const DEFAULTS = {
  siteContent: INITIAL_SITE_CONTENT,
  products: INITIAL_PRODUCTS,
  zones: INITIAL_ZONES,
  faqs: INITIAL_FAQS
};
const CONTENT_KEYS = Object.keys(DEFAULTS);

// Fills in fields that were added to the defaults after the content was saved.
function withDefaults(key, value) {
  if (value === null || value === undefined) return DEFAULTS[key];
  if (key !== 'siteContent') return value;
  const merged = { ...INITIAL_SITE_CONTENT, ...value };
  for (const [section, defaults] of Object.entries(INITIAL_SITE_CONTENT)) {
    if (defaults && typeof defaults === 'object' && !Array.isArray(defaults)) {
      merged[section] = { ...defaults, ...value[section] };
    }
  }
  delete merged.cloudflare;
  return merged;
}

// Turns the server's { key: { version, value } } into { values, versions }.
function toPublished(content) {
  const values = {};
  const versions = {};
  for (const key of CONTENT_KEYS) {
    values[key] = withDefaults(key, content?.[key]?.value);
    versions[key] = content?.[key]?.version || 0;
  }
  return { values, versions };
}

function readCachedContent() {
  try {
    return toPublished(JSON.parse(localStorage.getItem(CACHE_KEY)));
  } catch {
    return toPublished(null);
  }
}

// Adds newer fields and corrects the head office pin saved by early versions.
function upgradeOldZone(zone) {
  const defaults = INITIAL_ZONES.find((item) => item.id === zone.id);
  if (!defaults) return zone;
  const hasOldPin = zone.id === 'zone-dar' && zone.coordinates?.lat === -6.7924 && zone.coordinates?.lng === 39.2083;
  return { ...defaults, ...zone, ...(hasOldPin && { coordinates: defaults.coordinates }) };
}

// Brings page content saved by early versions up to date: blank pictures are refilled
// and the hero badge, which no longer exists, is dropped.
function upgradeOldSiteContent(saved, refillImages) {
  const upgraded = withDefaults('siteContent', saved);
  delete upgraded.hero.badge;
  if (refillImages) {
    for (const section of ['homePage', 'aboutPage', 'companyProfilePage']) {
      upgraded[section] = fillBlankPageImages(upgraded[section], INITIAL_SITE_CONTENT[section]);
    }
  }
  return upgraded;
}

function readOldDraft() {
  const draft = {};
  const refillImages = !localStorage.getItem(IMAGES_RESTORED_KEY);
  for (const [key, storageKey] of Object.entries(OLD_DRAFT_KEYS)) {
    try {
      let saved = JSON.parse(localStorage.getItem(storageKey));
      if (key === 'siteContent' && saved) saved = upgradeOldSiteContent(saved, refillImages);
      if (key === 'products' && saved && refillImages) saved = fillBlankProductImages(saved, INITIAL_PRODUCTS);
      if (key === 'zones' && saved) saved = saved.map(upgradeOldZone);
      if (saved && JSON.stringify(withDefaults(key, saved)) !== JSON.stringify(DEFAULTS[key])) draft[key] = saved;
    } catch {
      // unreadable: nothing to recover
    }
  }
  return Object.keys(draft).length ? draft : null;
}

export function AppProvider({ children }) {
  // Navigation / Routing
  const [currentRoute, setCurrentRoute] = useState(() => {
    return window.location.pathname || '/';
  });

  // Active product slug for deep routing (/catalog/:slug)
  const [activeProductSlug, setActiveProductSlug] = useState(null);

  // Auto-hiding dropdown menu state
  const [activeDropdown, setActiveDropdown] = useState(null);

  // Search modal state
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Mobile drawer state
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Dark mode
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('salama_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  // Apply dark mode class to html element
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('salama_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('salama_theme', 'light');
    }
  }, [darkMode]);

  // UTM tracking preservation
  const [utmParams, setUtmParams] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const params = {};
      for (const [k, v] of search.entries()) {
        if (k.startsWith('utm_') || k === 'ref') {
          params[k] = v;
        }
      }
      return params;
    } catch {
      return {};
    }
  });

  // Handle browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname || '/';
      setCurrentRoute(path);
      if (path.startsWith('/catalog/')) {
        const slug = path.replace('/catalog/', '');
        setActiveProductSlug(slug || null);
      } else {
        setActiveProductSlug(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Navigate function with history pushState and UTM preservation
  const navigate = (path, replace = false) => {
    setActiveDropdown(null);
    setIsMobileMenuOpen(false);

    let finalPath = path;
    if (path.startsWith('/catalog/') && path !== '/catalog') {
      const slug = path.replace('/catalog/', '');
      setActiveProductSlug(slug);
    } else {
      setActiveProductSlug(null);
    }

    // Preserve UTMs in query string if any exist
    const utmEntries = Object.entries(utmParams);
    let queryString = '';
    if (utmEntries.length > 0) {
      queryString = '?' + new URLSearchParams(utmParams).toString();
    }

    if (replace) {
      window.history.replaceState(null, '', finalPath + queryString);
    } else {
      window.history.pushState(null, '', finalPath + queryString);
    }
    setCurrentRoute(finalPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Website content. `published` is what visitors see; the four states below are the
  // editor's draft, which only reaches visitors through publishChanges().
  const [published, setPublished] = useState(readCachedContent);
  const [siteContent, setSiteContent] = useState(published.values.siteContent);
  const [products, setProducts] = useState(published.values.products);
  const [zones, setZones] = useState(published.values.zones);
  const [faqs, setFaqs] = useState(published.values.faqs);
  const [contentLoaded, setContentLoaded] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [oldDraft, setOldDraft] = useState(readOldDraft);

  const draft = { siteContent, products, zones, faqs };
  const unpublishedKeys = useMemo(
    () => CONTENT_KEYS.filter((key) => JSON.stringify(draft[key]) !== JSON.stringify(published.values[key])),
    [siteContent, products, zones, faqs, published]
  );

  const loadDraft = (values) => {
    if (values.siteContent) setSiteContent(withDefaults('siteContent', values.siteContent));
    if (values.products) setProducts(values.products);
    if (values.zones) setZones(values.zones);
    if (values.faqs) setFaqs(values.faqs);
  };

  const applyContent = (content) => {
    const next = toPublished(content);
    setPublished(next);
    loadDraft(next.values);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(content));
    } catch {
      // storage full or blocked: the site still works, it just isn't cached
    }
  };

  const refreshContent = async () => {
    const { content } = await api.getContent();
    applyContent(content);
    setContentLoaded(true);
  };

  useEffect(() => {
    // Earlier versions kept staff accounts, passwords included, in the browser.
    localStorage.removeItem('salama_cms_users_v1');
    localStorage.removeItem('salama_cms_current_user');
    refreshContent().catch(() => {
      // Backend not reachable: keep showing the cached or built-in content.
    });
  }, []);

  // Signed-in staff member, confirmed by the server. undefined = not checked yet.
  const [currentUser, setCurrentUser] = useState(undefined);

  // Warn before closing the tab with unpublished edits
  useEffect(() => {
    if (!currentUser || !unpublishedKeys.length) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [currentUser, unpublishedKeys]);

  // Toast Notification System
  const [toasts, setToasts] = useState([]);
  const addToast = (message, type = 'success', duration = 3500) => {
    const id = Date.now() + Math.random().toString();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  };
  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Reusable Confirmation Modal
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Confirm',
    cancelText: 'Cancel',
    type: 'primary',
    onConfirm: () => {}
  });

  const showConfirm = ({ title, message, confirmText, cancelText, type, onConfirm }) => {
    setConfirmModal({
      isOpen: true,
      title: title || 'Are you sure?',
      message: message || '',
      confirmText: confirmText || 'Proceed',
      cancelText: cancelText || 'Cancel',
      type: type || 'primary',
      onConfirm: () => {
        if (onConfirm) onConfirm();
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      }
    });
  };

  const closeConfirm = () => {
    setConfirmModal((prev) => ({ ...prev, isOpen: false }));
  };

  // Clipboard helper with automatic toast
  const copyToClipboard = (text, label = 'Copied to clipboard!') => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        addToast(label, 'info');
      }).catch(() => {
        // fallback
        fallbackCopy(text, label);
      });
    } else {
      fallbackCopy(text, label);
    }
  };

  const fallbackCopy = (text, label) => {
    const el = document.createElement('textarea');
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    addToast(label, 'info');
  };

  // Staff sign-in. The server checks the password and every later request.
  const checkSession = async () => {
    const session = await api.getSession();
    setCurrentUser(session.user);
    return session;
  };

  const startSession = async (signIn) => {
    try {
      const { user } = await signIn();
      setCurrentUser(user);
      addToast(`Welcome, ${user.name} (${user.role})!`, 'success');
      return { success: true, user };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  const login = (email, password) => startSession(() => api.signIn(email, password));
  const setUpFirstAdmin = (details) => startSession(() => api.setUp(details));

  const logout = async () => {
    try {
      await api.signOut();
    } catch (error) {
      addToast(`Could not sign out: ${error.message}`, 'error');
      return;
    }
    setCurrentUser(null);
    loadDraft(published.values);
    addToast('Logged out of Admin Portal successfully', 'info');
    navigate('/');
  };

  const handleApiError = (error) => {
    if (error.status === 401) setCurrentUser(null);
    addToast(error.message, 'error', 7000);
  };

  // Publishing
  const publishChanges = async () => {
    if (!contentLoaded) {
      addToast('The live content has not loaded yet. Reload the page and try again.', 'error');
      return false;
    }
    setIsPublishing(true);
    try {
      const changes = Object.fromEntries(unpublishedKeys.map((key) => [
        key, { value: draft[key], baseVersion: published.versions[key] }
      ]));
      const { content } = await api.publish(changes);
      applyContent(content);
      addToast('Published. Visitors see your changes the next time they load a page.', 'success');
      return true;
    } catch (error) {
      handleApiError(error);
      return false;
    } finally {
      setIsPublishing(false);
    }
  };

  const discardChanges = async () => {
    try {
      await refreshContent();
      addToast('Draft discarded. Showing the published content.', 'info');
    } catch (error) {
      handleApiError(error);
    }
  };

  const loadOldDraft = () => {
    loadDraft(oldDraft);
    setOldDraft(null);
    addToast('Your earlier edits are loaded as a draft. Check them, then publish.', 'info');
  };

  const deleteOldDraft = () => {
    Object.values(OLD_DRAFT_KEYS).forEach((key) => localStorage.removeItem(key));
    setOldDraft(null);
  };

  const hasPermission = (permission) => {
    if (!currentUser) return false;
    return currentUser.permissions.includes(permission);
  };

  // Clears the Cloudflare cache. The API token stays on the server.
  const purgeCloudflareCache = async (urls, everything = false) => {
    try {
      await api.purgeCache({ urls, everything });
      addToast('Cloudflare cache purged.', 'success');
      return 'Purged';
    } catch (error) {
      handleApiError(error);
      return error.message;
    }
  };

  // Puts the published website back to the built-in content for everyone.
  const resetToFactoryDefaults = async () => {
    try {
      const { content } = await api.resetContent();
      applyContent(content);
      addToast('The website is back to its original content.', 'info');
    } catch (error) {
      handleApiError(error);
    }
  };

  const exportBackup = () => {
    const backup = {
      siteContent,
      products,
      zones,
      faqs,
      exportedAt: new Date().toISOString()
    };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', dataStr);
    dlAnchor.setAttribute('download', `salama_pharma_cms_backup_${new Date().toISOString().slice(0, 10)}.json`);
    dlAnchor.click();
    addToast('CMS Database backup exported as JSON.', 'success');
  };

  const importBackup = (jsonString) => {
    try {
      const data = JSON.parse(jsonString);
      const lists = ['products', 'zones', 'faqs'];
      if (!CONTENT_KEYS.some((key) => data[key]) || lists.some((key) => data[key] && !Array.isArray(data[key]))) {
        throw new Error('Not a backup file');
      }
      loadDraft(data);
      addToast('Backup loaded as a draft. Publish it to make it live.', 'success');
      return true;
    } catch (err) {
      addToast('Failed to import JSON: invalid format.', 'error');
      return false;
    }
  };

  return (
    <AppContext.Provider
      value={{
        currentRoute,
        setCurrentRoute,
        navigate,
        activeProductSlug,
        setActiveProductSlug,
        activeDropdown,
        setActiveDropdown,
        isSearchOpen,
        setIsSearchOpen,
        isMobileMenuOpen,
        setIsMobileMenuOpen,
        darkMode,
        setDarkMode,
        utmParams,
        siteContent,
        setSiteContent,
        products,
        setProducts,
        zones,
        setZones,
        faqs,
        setFaqs,
        unpublishedKeys,
        isPublishing,
        publishChanges,
        discardChanges,
        oldDraft,
        loadOldDraft,
        deleteOldDraft,
        currentUser,
        checkSession,
        login,
        setUpFirstAdmin,
        handleApiError,
        logout,
        hasPermission,
        toasts,
        addToast,
        removeToast,
        confirmModal,
        showConfirm,
        closeConfirm,
        copyToClipboard,
        purgeCloudflareCache,
        resetToFactoryDefaults,
        exportBackup,
        importBackup
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
