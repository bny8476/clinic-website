import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { broadcastAuthEvent, subscribeAuthEvents } from '../utils/multiTabAuth';

export function parseJwtPayload(token) {
  if (!token || typeof token !== 'string') throw new Error('Invalid token');
  const parts = token.split('.');
  if (parts.length < 2) throw new Error('Malformed JWT: missing payload segment');
  const base64url = parts[1];

  const base64 = base64url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(base64url.length + (4 - (base64url.length % 4)) % 4, '=');

  try {
    return JSON.parse(atob(base64));
  } catch {
    throw new Error('Malformed JWT: payload is not valid base64url');
  }
}

export function isTokenValid(token) {
  if (!token) return false;
  try {
    const { exp } = parseJwtPayload(token);
    if (!exp) return false;
    return (exp * 1000) > (Date.now() + 10_000); // 10-sec buffer
  } catch {
    return false;
  }
}

export const ROLE_DASHBOARDS = {
  ROLE_SUPER_ADMIN: '/super-admin/dashboard',
  SUPER_ADMIN: '/super-admin/dashboard',
  ROLE_SYSTEM_ADMIN: '/admin/dashboard',
  SYSTEM_ADMIN: '/admin/dashboard',
  ROLE_ADMIN: '/admin/dashboard',
  ADMIN: '/admin/dashboard',
  ROLE_BRANCH_ADMIN: '/branch-admin/analytics',
  BRANCH_ADMIN: '/branch-admin/analytics',
  ROLE_DOCTOR: '/doctor/dashboard',
  DOCTOR: '/doctor/dashboard',
  ROLE_NURSE: '/nurse/dashboard',
  NURSE: '/nurse/dashboard',
  ROLE_PHARMACIST: '/pharmacy/dashboard',
  PHARMACIST: '/pharmacy/dashboard',
  ROLE_PHARMACY_STAFF: '/pharmacy/dashboard',
  ROLE_STOREKEEPER: '/pharmacy/storekeeper-dashboard',
  ROLE_LAB_TECH: '/lab/dashboard',
  ROLE_LAB_TECHNICIAN: '/lab/dashboard',
  ROLE_LAB: '/lab/dashboard',
  ROLE_PATHOLOGIST: '/lab/dashboard',
  LAB_TECH: '/lab/dashboard',
  LAB_TECHNICIAN: '/lab/dashboard',
  LAB: '/lab/dashboard',
  PATHOLOGIST: '/lab/dashboard',
  ROLE_RADIOLOGIST: '/radiologist/dashboard',
  RADIOLOGIST: '/radiologist/dashboard',
  RADIOLOGY: '/radiologist/dashboard',
  ROLE_RECEPTIONIST: '/reception/dashboard',
  ROLE_RECEPTION: '/reception/dashboard',
  RECEPTION: '/reception/dashboard',
  ROLE_FINANCE: '/finance/dashboard',
  ACCOUNTANT: '/finance/dashboard',
  ROLE_ACCOUNTANT: '/finance/dashboard',
  ROLE_HR: '/hr/dashboard',
  HR: '/hr/dashboard',
  ROLE_SUPPORT: '/support/dashboard',
  SUPPORT: '/support/dashboard',
  ROLE_CUSTOMER_SUPPORT: '/support/dashboard',
  CUSTOMER_SUPPORT: '/support/dashboard',
  ROLE_INVENTORY_MANAGER: '/inventory/dashboard',
  INVENTORY_MANAGER: '/inventory/dashboard',
  ROLE_STORE_MANAGER: '/inventory/dashboard',
  STORE_MANAGER: '/inventory/dashboard',
  ROLE_MARKETING: '/marketing/dashboard',
  MARKETING: '/marketing/dashboard',
  ROLE_AMBULANCE: '/ambulance/dashboard',
  AMBULANCE: '/ambulance/dashboard',
  ROLE_VENDOR: '/vendor/dashboard',
  VENDOR: '/vendor/dashboard',
  ROLE_INSURANCE: '/insurance/dashboard',
  INSURANCE: '/insurance/dashboard',
  MANAGER: '/branch-admin/analytics',
  ROLE_PATIENT: '/patient/dashboard',
  PATIENT: '/patient/dashboard',
};

const ROLE_PRIORITY_ORDER = [
  'ROLE_SUPER_ADMIN', 'SUPER_ADMIN',
  'ROLE_SYSTEM_ADMIN', 'SYSTEM_ADMIN',
  'ROLE_ADMIN', 'ADMIN',
  'ROLE_BRANCH_ADMIN', 'BRANCH_ADMIN',
  'ROLE_DOCTOR', 'DOCTOR',
  'ROLE_NURSE', 'NURSE',
  'ROLE_PHARMACIST', 'PHARMACIST', 'ROLE_PHARMACY_STAFF', 'ROLE_STOREKEEPER',
  'ROLE_LAB_TECH', 'ROLE_LAB_TECHNICIAN', 'ROLE_LAB', 'ROLE_PATHOLOGIST', 'LAB_TECH', 'LAB_TECHNICIAN', 'LAB', 'PATHOLOGIST',
  'ROLE_RADIOLOGIST', 'RADIOLOGIST', 'RADIOLOGY',
  'ROLE_RECEPTIONIST', 'ROLE_RECEPTION', 'RECEPTION',
  'ROLE_FINANCE', 'ROLE_ACCOUNTANT', 'ACCOUNTANT',
  'ROLE_HR', 'HR',
  'ROLE_SUPPORT', 'SUPPORT', 'ROLE_CUSTOMER_SUPPORT', 'CUSTOMER_SUPPORT',
  'ROLE_INVENTORY_MANAGER', 'INVENTORY_MANAGER', 'ROLE_STORE_MANAGER', 'STORE_MANAGER',
  'ROLE_MARKETING', 'MARKETING',
  'ROLE_AMBULANCE', 'AMBULANCE',
  'ROLE_VENDOR', 'VENDOR',
  'ROLE_INSURANCE', 'INSURANCE',
  'MANAGER',
  'ROLE_PATIENT', 'PATIENT',
];

export function extractRoles(roles) {
  if (!roles) return [];
  let roleList = [];
  if (Array.isArray(roles)) {
    roleList = roles;
  } else if (typeof roles === 'string') {
    roleList = roles.split(',').map(s => s.trim());
  } else if (typeof roles === 'object') {
    roleList = [roles];
  }

  const result = [];
  for (const item of roleList) {
    if (!item) continue;
    if (typeof item === 'string') {
      result.push(item);
    } else if (typeof item === 'object') {
      const val = item.authority || item.name || item.role || item.code || item.value;
      if (typeof val === 'string') {
        result.push(val);
      }
    }
  }
  return result;
}

export function getDefaultDashboardRoute(rawRoles = []) {
  const roles = extractRoles(rawRoles);
  if (!roles || !Array.isArray(roles) || roles.length === 0) {
    return '/patient/dashboard';
  }

  const normalizedUserRoles = roles.map(r => r.toUpperCase().replace(/^ROLE_/, ''));
  if (normalizedUserRoles.includes('PHARMACIST') && normalizedUserRoles.includes('INVENTORY_MANAGER')) {
    return '/pharmacy/storekeeper-dashboard';
  }

  for (const pRole of ROLE_PRIORITY_ORDER) {
    if (roles.includes(pRole)) {
      return ROLE_DASHBOARDS[pRole] || '/patient/dashboard';
    }
  }

  for (const pRole of ROLE_PRIORITY_ORDER) {
    const normPRole = pRole.toUpperCase().replace(/^ROLE_/, '');
    if (normalizedUserRoles.includes(normPRole)) {
      return ROLE_DASHBOARDS[pRole] || '/patient/dashboard';
    }
  }

  const mapped = roles.find(r => ROLE_DASHBOARDS[r]);
  return (mapped && ROLE_DASHBOARDS[mapped]) || '/patient/dashboard';
}

const useAuthStore = create(
  persist(
    (set, get) => ({
      token: null,
      refreshToken: null,
      user: null,
      roles: [],
      permissions: [],
      mfaPending: false,
      mfaEmail: null,
      error: null,
      isLoading: false,
      isInitializingAuth: true,
      sessionExpiredNotice: null,

      initAuth: async () => {
        set({ isInitializingAuth: true });
        const { token, refreshToken } = get();

        // If no token and no refresh token in state, user is an unauthenticated guest — skip refresh request
        if (!token && !refreshToken) {
          set({
            token: null,
            refreshToken: null,
            user: null,
            roles: [],
            permissions: [],
            isInitializingAuth: false,
          });
          return;
        }

        try {
          const { axiosPublic, axiosPrivate } = await import('../api/axios');

          if (token && isTokenValid(token)) {
            // Validate existing token with /api/auth/me
            try {
              const profileRes = await axiosPrivate.get('/auth/me');
              const data = profileRes.data;
              set({
                user: data.user || get().user,
                roles: Array.from(data.roles || get().roles || []),
                permissions: Array.from(data.permissions || get().permissions || []),
                isInitializingAuth: false,
              });
              return;
            } catch (_err) {
              // Token is valid locally — retain active session state on reload and exit initAuth
              set({ isInitializingAuth: false });
              return;
            }
          }

          // Try refreshing token via refresh cookie / token
          const refreshRes = await axiosPublic.post(
            '/auth/refresh',
            refreshToken ? { refreshToken } : {},
            { withCredentials: true }
          );

          if (refreshRes.data && (refreshRes.data.accessToken || refreshRes.data.token)) {
            const newAccessToken = refreshRes.data.accessToken || refreshRes.data.token;
            const newRefreshToken = refreshRes.data.refreshToken || refreshToken;
            const parsed = parseJwtPayload(newAccessToken);

            set({
              token: newAccessToken,
              refreshToken: newRefreshToken || null,
              user: refreshRes.data.user || { id: parsed.userId, email: parsed.sub, name: parsed.sub },
              roles: Array.from(refreshRes.data.roles || parsed.roles || []),
              permissions: Array.from(refreshRes.data.permissions || parsed.permissions || []),
              isInitializingAuth: false,
            });
            return;
          }
        } catch (_err) {
          // If refresh fails on startup, clear invalid credentials silently
          set({ token: null, refreshToken: null, user: null, roles: [], permissions: [] });
        } finally {
          set({ isInitializingAuth: false });
        }
      },

      login: async (email, password, rememberMe = false) => {
        set({ isLoading: true, error: null, sessionExpiredNotice: null });
        try {
          const { axiosPublic } = await import('../api/axios');
          const res = await axiosPublic.post('/auth/login', { email, password }, { withCredentials: true });

          if (res.data.mfaRequired) {
            set({ mfaPending: true, mfaEmail: res.data.email, isLoading: false });
            return { success: false, mfaRequired: true };
          }

          const { token, accessToken, refreshToken, user, roles, permissions } = res.data;
          const jwtToken = accessToken || token;
          const parsed = parseJwtPayload(jwtToken);
          const finalRoles = Array.from(roles || parsed.roles || []);
          const finalPermissions = Array.from(permissions || parsed.permissions || []);
          const finalUser = user || { id: parsed.userId, email: parsed.sub, name: parsed.sub };

          set({
            token: jwtToken,
            refreshToken: refreshToken || null,
            user: finalUser,
            roles: finalRoles,
            permissions: finalPermissions,
            mfaPending: false,
            isLoading: false,
            error: null,
          });

          return { success: true, user: finalUser, roles: finalRoles };
        } catch (err) {
          let errorMsg = 'Invalid email or password';
          if (err.response?.status === 423) {
            errorMsg = 'Account is locked due to multiple failed attempts. Please try again later.';
          } else if (typeof err.response?.data === 'string') {
            errorMsg = err.response.data;
          } else if (err.response?.data?.message) {
            errorMsg = err.response.data.message;
          }
          set({ error: errorMsg, isLoading: false });
          return { success: false, error: errorMsg };
        }
      },

      verifyMfa: async (email, otp) => {
        set({ isLoading: true, error: null });
        try {
          const { axiosPublic } = await import('../api/axios');
          const res = await axiosPublic.post('/auth/login/mfa', { email, otp }, { withCredentials: true });

          const { token, accessToken, refreshToken, user, roles, permissions } = res.data;
          const jwtToken = accessToken || token;
          const parsed = parseJwtPayload(jwtToken);
          const finalRoles = Array.from(roles || parsed.roles || []);
          const finalPermissions = Array.from(permissions || parsed.permissions || []);
          const finalUser = user || { id: parsed.userId, email: parsed.sub, name: parsed.sub };

          set({
            token: jwtToken,
            refreshToken: refreshToken || null,
            user: finalUser,
            roles: finalRoles,
            permissions: finalPermissions,
            mfaPending: false,
            mfaEmail: null,
            isLoading: false,
            error: null,
          });

          return { success: true, user: finalUser, roles: finalRoles };
        } catch (err) {
          const errorMsg = typeof err.response?.data === 'string' ? err.response.data : 'Invalid or expired OTP';
          set({ error: errorMsg, isLoading: false });
          return { success: false, error: errorMsg };
        }
      },

      refresh: async () => {
        const inMemoryRefreshToken = get().refreshToken;
        const currentToken = get().token;
        if (!inMemoryRefreshToken && !currentToken) return null;

        try {
          const { axiosPublic } = await import('../api/axios');

          const res = await axiosPublic.post(
            '/auth/refresh',
            inMemoryRefreshToken ? { refreshToken: inMemoryRefreshToken } : {},
            { withCredentials: true }
          );

          const newAccessToken = res.data.accessToken || res.data.token;
          const newRefreshToken = res.data.refreshToken || inMemoryRefreshToken;

          if (!newAccessToken) return null;

          const parsed = parseJwtPayload(newAccessToken);
          set({
            token: newAccessToken,
            refreshToken: newRefreshToken || null,
            user: res.data.user || get().user || { id: parsed.userId, email: parsed.sub, name: parsed.sub },
            roles: Array.from(res.data.roles || parsed.roles || get().roles || []),
            permissions: Array.from(res.data.permissions || parsed.permissions || get().permissions || []),
          });

          return newAccessToken;
        } catch (err) {
          // If refresh fails with 401/403, the refresh token is expired or invalid
          // Automatically log the user out and redirect to login
          const status = err?.response?.status;
          if (status === 401 || status === 403) {
            get().handleSessionExpired('Your session has expired. Please sign in again.');
          }
          return null;
        }
      },

      forgotPassword: async (email) => {
        set({ isLoading: true, error: null });
        try {
          const { axiosPublic } = await import('../api/axios');
          await axiosPublic.post('/auth/password/forgot', { email });
          set({ isLoading: false });
          return true;
        } catch (err) {
          set({ error: typeof err.response?.data === 'string' ? err.response.data : 'Failed to send reset code', isLoading: false });
          return false;
        }
      },

      resetPassword: async (email, otp, newPassword) => {
        set({ isLoading: true, error: null });
        try {
          const { axiosPublic } = await import('../api/axios');
          await axiosPublic.post('/auth/password/reset', { email, otp, newPassword });
          set({ isLoading: false });
          return true;
        } catch (err) {
          set({ error: typeof err.response?.data === 'string' ? err.response.data : 'Failed to reset password', isLoading: false });
          return false;
        }
      },

      clearError: () => set({ error: null }),

      handleSessionExpired: (reason = 'Your session has expired. Please sign in again.') => {
        set({ sessionExpiredNotice: reason });
        get().logout(reason, false);
      },

      logout: async (reason = null, notifyCrossTab = true) => {
        const inMemoryRefreshToken = get().refreshToken;

        set({
          token: null,
          refreshToken: null,
          user: null,
          roles: [],
          permissions: [],
          mfaPending: false,
          mfaEmail: null,
          error: null,
        });

        localStorage.removeItem('activeRole');
        localStorage.removeItem('mustChangePassword');

        if (notifyCrossTab) {
          broadcastAuthEvent('LOGOUT', { reason });
        }

        try {
          const { axiosPrivate } = await import('../api/axios');
          await axiosPrivate.post(
            '/auth/logout',
            inMemoryRefreshToken ? { refreshToken: inMemoryRefreshToken } : {},
            { withCredentials: true }
          );
        } catch (_err) {
          // Ignore backend errors during logout
        }
      },

      clearStaleToken: () => {
        const { token } = get();
        if (token && !isTokenValid(token)) {
          set({ token: null, refreshToken: null, user: null, roles: [], permissions: [] });
        }
      },

      isAuthenticated: () => {
        const { token } = get();
        return isTokenValid(token);
      },

      hasRole: (role) => get().roles.includes(role),
      hasPermission: (perm) => get().permissions.includes(perm),
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        token: state.token,
        refreshToken: state.refreshToken,
        user: state.user,
        roles: state.roles,
        permissions: state.permissions,
      }),
    }
  )
);

// Subscribe to multi-tab logout events
if (typeof window !== 'undefined') {
  subscribeAuthEvents((reason) => {
    const state = useAuthStore.getState();
    if (state.token) {
      useAuthStore.setState({
        token: null,
        refreshToken: null,
        user: null,
        roles: [],
        permissions: [],
        sessionExpiredNotice: reason || 'You were logged out from another tab.',
      });
    }
  });
}

export default useAuthStore;

