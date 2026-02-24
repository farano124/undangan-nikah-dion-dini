import { util } from '../../common/util.js';
import { bs } from '../../libs/bootstrap.js';
import { storage } from '../../common/storage.js';
import { session } from '../../common/session.js';
import { pool, cacheRequest } from '../../connection/request.js';
import { apiGetUser } from '../../connection/supabase.js';

export const auth = (() => {

    /**
     * @type {ReturnType<typeof storage>|null}
     */
    let user = null;

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const login = (button) => {
        const btn = util.disableButton(button);

        const formEmail = document.getElementById('loginEmail');
        const formPassword = document.getElementById('loginPassword');

        formEmail.disabled = true;
        formPassword.disabled = true;

        session.login({ email: formEmail.value, password: formPassword.value }).then((res) => {
            if (res) {
                formEmail.value = null;
                formPassword.value = null;
                bs.modal('mainModal').hide();
            }
        }).finally(() => {
            btn.restore();
            formEmail.disabled = false;
            formPassword.disabled = false;
        });
    };

    /**
     * @returns {Promise<void>}
     */
    const clearSession = async () => {
        await pool.restart(cacheRequest);
        user.clear();
        await session.logout();
        bs.modal('mainModal').show();
    };

    /**
     * Ambil detail user admin dari Supabase.
     * @returns {Promise<{data: object, code: number}>}
     */
    const getDetailUser = async () => {
        try {
            const data = await apiGetUser();

            Object.entries(data).forEach(([k, v]) => user.set(k, v));

            // Kembalikan format yang kompatibel dengan kode admin.js lama
            return { data, code: 200 };
        } catch (err) {
            clearSession();
            throw err;
        }
    };

    /**
     * @returns {ReturnType<typeof storage>|null}
     */
    const getUserStorage = () => user;

    /**
     * @returns {void}
     */
    const init = () => {
        user = storage('user');
    };

    return {
        init,
        login,
        clearSession,
        getDetailUser,
        getUserStorage,
    };
})();