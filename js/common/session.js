import { storage } from './storage.js';
import {
    supabase,
    apiLogin,
    apiLogout,
    apiGetConfig,
    getSession,
} from '../connection/supabase.js';

export const session = (() => {

    /**
     * @type {ReturnType<typeof storage>|null}
     */
    let ses = null;

    /**
     * @returns {string|null}
     */
    const getToken = () => ses.get('token');

    /**
     * @param {string} token
     * @returns {void}
     */
    const setToken = (token) => ses.set('token', token);

    /**
     * @param {{email: string, password: string}} body
     * @returns {Promise<boolean>}
     */
    const login = (body) => {
        return apiLogin(body.email, body.password)
            .then((res) => {
                setToken(res.token);
                return true;
            })
            .catch((err) => {
                alert(err.message ?? String(err));
                return false;
            });
    };

    /**
     * @returns {Promise<void>}
     */
    const logout = async () => {
        await apiLogout();
        ses.unset('token');
    };

    /**
     * Cek apakah user adalah admin.
     * Dengan Supabase, token JWT punya 3 bagian.
     * @returns {boolean}
     */
    const isAdmin = () => String(getToken() ?? '.').split('.').length === 3;

    /**
     * Refresh token dari Supabase session yang aktif.
     * Dipanggil saat init agar token selalu fresh.
     * @returns {Promise<void>}
     */
    const refreshFromSupabase = async () => {
        const sbSession = await getSession();
        if (sbSession?.access_token) {
            setToken(sbSession.access_token);
        }
    };

    /**
     * Ambil konfigurasi undangan untuk tamu berdasarkan access_key.
     * @param {string} accessKey
     * @returns {Promise<{data: object, code: number}>}
     */
    const guest = async (accessKey) => {
        try {
            const data = await apiGetConfig(accessKey);
            const config = storage('config');
            for (const [k, v] of Object.entries(data)) {
                config.set(k, v);
            }
            setToken(accessKey);
            return { data, code: 200 };
        } catch (err) {
            alert(err.message ?? String(err));
            throw err;
        }
    };

    /**
     * Decode JWT payload (untuk admin).
     * @returns {object|null}
     */
    const decode = () => {
        if (!isAdmin()) return null;
        try {
            const base64 = getToken().split('.')[1];
            const pad = base64.length % 4 === 0 ? base64 : base64 + '='.repeat(4 - (base64.length % 4));
            return JSON.parse(atob(pad.replace(/-/g, '+').replace(/_/g, '/')));
        } catch {
            return null;
        }
    };

    /**
     * Cek apakah token admin masih valid (belum expired).
     * @returns {boolean}
     */
    const isValid = () => {
        if (!isAdmin()) return false;
        return (decode()?.exp ?? 0) > (Date.now() / 1000);
    };

    /**
     * @returns {void}
     */
    const init = () => {
        ses = storage('session');

        // Sinkronkan token dari Supabase session (jika ada)
        refreshFromSupabase();

        // Perbarui token otomatis saat Supabase refresh
        supabase.auth.onAuthStateChange((_event, sbSession) => {
            if (sbSession?.access_token) {
                setToken(sbSession.access_token);
            }
        });
    };

    return {
        init,
        guest,
        isValid,
        login,
        logout,
        decode,
        isAdmin,
        setToken,
        getToken,
    };
})();