const API_BASE = import.meta.env.VITE_API_URL || ''

export async function login(username, password) {
    const form = new URLSearchParams()
    form.append('username', username)
    form.append('password', password)

    const res = await fetch(`${API_BASE}/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
    })

    if (!res.ok) {
        let detail = `Login failed (${res.status})`
        try {
            const err = await res.json()
            detail = err.detail || detail
        } catch (_) {
            // response was not JSON (e.g. nginx error HTML) — use status text
            detail = res.statusText || detail
        }
        throw new Error(detail)
    }

    return res.json() // { access_token, token_type }
}

export function logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('username')
}

export function getToken() {
    return localStorage.getItem('token')
}
