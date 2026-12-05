/* Copyright (C) 2026 THERSANE www.thersane.fr
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

/**
 * The entry Inbox of the top menu (and the envelope of the top bar) opens Inbox in a window (or a tab) of its own, and
 * brings forward the one already open instead of opening another (1.174.0).
 * - The tabs of Inbox answer on their BroadcastChannel (js/inbox.js): this page knows whether one is open, and
 *   whether it is the window of the installed application.
 * - Tab of the browser: Inbox opened from here is a window named after the instance and the entity; a click finds it
 *   by its name (window.open('', name) does not load it again) and gives it the focus. A tab opened another way (by
 *   hand, a bookmark) cannot be reached from here: the browser never lets a page bring forward a tab it did not open.
 *   That tab is told to make itself seen (its title blinks) and this page says it is open.
 * - The browser may also refuse to bring forward a tab it found (another window, window manager): still hidden 300 ms
 *   after, it is said the same way. A second click within 3 s says it too: the user does not see Inbox come.
 * - The dialog offers « Open here » (this tab) and « Open another window/tab » (never the one of that name).
 * - Setting menu_open (My account > Display): app (default: the application when installed, else a window of its
 *   own), window, tab. A window refused by the browser falls back to a tab, then to this page.
 * - Setting app (default) and the application installed (open, or marked installed by the pages of Inbox): the
 *   click is left to the browser, as a link to a new tab. With « Open supported links » of the application, Chrome
 *   launches it or hands the link to its open window (launch_handler focus-existing); else a tab, that tells how.
 * - Setting window or tab while the application is installed: an empty window or tab filled by script (Chrome may
 *   leave it alone), with open=window|tab in the address: an application that receives it says why it came.
 * - Ctrl, Shift, Cmd or middle click: the usual behaviour of the browser.
 */
(function () {
	'use strict';

	const script = document.currentScript;
	const data = (script && script.dataset) || {};
	const url = data.url || '';
	const channelName = data.channel || '';
	if (!url || !channelName) {
		return;
	}
	const path = new URL(url, location.href).pathname;
	// Name of the window of Inbox: per instance and entity, as its channel
	const NAME = 'dolibarr-' + channelName.replace(/[^a-z0-9]+/gi, '-');

	/** The installed application of Inbox is in this browser: marked by the pages of Inbox (js/inbox.js, same key) */
	function isInstalled() {
		try {
			return localStorage.getItem('inbox-app-installed:' + url) === '1';
		} catch (err) {
			return false;
		}
	}
	/**
	 * A browser window of its own (setting « Open Inbox from the menu »: window, or app when the application is not
	 * installed in this browser): without tabs nor bookmarks, the size and place it had last time (kept by
	 * js/inbox.js under the same key), else centred. Not on a phone: a window there is only a tab
	 */
	function features() {
		const own = data.mode === 'window' || (data.mode !== 'tab' && !isInstalled());
		if (!own || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 900)) {
			return '';
		}
		const sw = screen.availWidth || window.outerWidth;
		const sh = screen.availHeight || window.outerHeight;
		let g = null;
		try {
			g = JSON.parse(localStorage.getItem('inbox-window:main' + channelName.slice('inbox'.length)) || 'null');
		} catch (e) {
			g = null;
		}
		const w = Math.round(Math.min(sw, g && g.w > 300 ? g.w : Math.min(1500, sw * 0.9)));
		const h = Math.round(Math.min(sh, g && g.h > 300 ? g.h : sh * 0.9));
		const left = g && Number.isFinite(g.x) ? g.x : Math.round((screen.availLeft || 0) + (sw - w) / 2);
		const top = g && Number.isFinite(g.y) ? g.y : Math.round((screen.availTop || 0) + (sh - h) / 2);
		return 'popup,width=' + w + ',height=' + h + ',left=' + left + ',top=' + top;
	}
	/** Inbox in a new window (or tab), a found one never reused; null when the browser refuses */
	function openNew(href, name) {
		const f = features();
		return f ? window.open(href, name, f) : window.open(href, name);
	}

	// A page of Dolibarr loaded in the window that held Inbox (« Back to Dolibarr »): it gives the name back, else a
	// click on the menu would find it and load Inbox over the page
	if (window.name === NAME) {
		window.name = '';
	}

	// Tabs of Inbox open in this browser: id => {app}
	const open = new Map();
	let bc = null;
	try {
		bc = new BroadcastChannel(channelName);
	} catch (e) {
		return;
	}
	bc.onmessage = e => {
		const msg = e.data || {};
		if (msg.type === 'here' && msg.id) {
			open.set(msg.id, { app: !!msg.app });
		} else if (msg.type === 'gone' && msg.id) {
			open.delete(msg.id);
		}
	};
	function ask() {
		open.clear();
		bc.postMessage({ type: 'where' });
	}
	ask();
	// A tab closed while this one was hidden said nothing (frozen tabs do not answer either): asked again
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') {
			ask();
		}
	});

	function isMenuLink(a) {
		if (!a || !a.href || a.target && a.target !== '_self') {
			return false;
		}
		if (!a.closest('#mainmenutd_inbox') && !a.classList.contains('inbox-topbar')) {
			return false;
		}
		try {
			return new URL(a.href, location.href).pathname === path;
		} catch (err) {
			return false;
		}
	}

	/** Inbox is open in a tab this page cannot reach: said, with a way to open it here anyway */
	function sayOpen(href) {
		let dlg = document.getElementById('inbox-menulink-dialog');
		if (!dlg) {
			dlg = document.createElement('dialog');
			dlg.id = 'inbox-menulink-dialog';
			dlg.style.cssText = 'max-width:34em;padding:1.2em 1.4em;border:1px solid #ccc;border-radius:3px';
			const p = document.createElement('p');
			p.style.marginTop = '0';
			p.textContent = data.labelOpen || '';
			const hint = document.createElement('p');
			hint.className = 'opacitymedium small';
			hint.textContent = data.labelHint || '';
			const bar = document.createElement('div');
			bar.style.cssText = 'display:flex;justify-content:space-between;gap:1em;margin-top:1em';
			const button = (label, cls, fn) => {
				const b = document.createElement('button');
				b.type = 'button';
				b.className = cls;
				b.style.whiteSpace = 'nowrap';
				b.textContent = label;
				b.addEventListener('click', fn);
				return b;
			};
			const cancel = button(data.labelClose || 'Close', 'button button-cancel', () => dlg.close());
			// Inbox in this page: it stays where the user is
			const here = button(data.labelHere || 'Open here', 'button button-cancel', () => {
				dlg.close();
				location.href = dlg.dataset.href;
			});
			// Another tab, never the one of that name (it may be the tab the browser did not show)
			// Primary action: the action button of Dolibarr, in the colour of the theme
			const go = button(data.labelAnyway || 'Open', 'butAction', () => {
				dlg.close();
				if (!openNew(dlg.dataset.href, '_blank')) {
					location.href = dlg.dataset.href;
				}
			});
			go.dataset.primary = '1';
			go.style.margin = '0';
			const right = document.createElement('div');
			right.style.cssText = 'display:flex;align-items:center;gap:0.5em';
			right.append(here, go);
			bar.append(cancel, right);
			dlg.append(p, hint, bar);
			document.body.appendChild(dlg);
		}
		dlg.dataset.href = href;
		// The tab of Inbox blinks its title while it is hidden
		bc.postMessage({ type: 'wanted' });
		if (typeof dlg.showModal === 'function' && !dlg.open) {
			dlg.showModal();
			dlg.querySelector('[data-primary]').focus();
		}
	}

	/** Is the tab of Inbox found by its name hidden? Unknown (not readable) counts as shown */
	function hidden(w) {
		try {
			return !w.closed && w.document.visibilityState === 'hidden';
		} catch (err) {
			return false;
		}
	}

	// A second click within a few seconds: the user does not see Inbox come (other window, focus refused)
	const REPEAT_MS = 3000;
	let lastClick = 0;

	document.addEventListener('click', e => {
		if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
			return;
		}
		const a = e.target && e.target.closest ? e.target.closest('a') : null;
		if (!isMenuLink(a)) {
			return;
		}
		const tabs = Array.from(open.values());
		const tabsOfBrowser = tabs.filter(t => !t.app);
		const now = Date.now();
		const repeat = now - lastClick < REPEAT_MS;
		lastClick = now;
		if (repeat && tabs.length) {
			e.preventDefault();
			sayOpen(a.href);
			return;
		}
		const installed = isInstalled();
		const appOpen = tabs.some(t => t.app);
		const mode = data.mode === 'window' || data.mode === 'tab' ? data.mode : 'app';
		if (mode === 'app' && !tabsOfBrowser.length && (appOpen || installed)) {
			// The installed application, open or not: a plain link to a new tab, that Chrome hands to it with « Open
			// supported links » (focus-existing), never a window of its own the browser would keep
			a.target = '_blank';
			setTimeout(() => a.removeAttribute('target'), 0);
			return;
		}
		e.preventDefault();
		let href = a.href;
		if (mode !== 'app' && (installed || appOpen)) {
			// A tab or a window asked while the application is installed: an empty one filled by script, which Chrome
			// may leave alone; the wish goes in the address, the application tells the user if Chrome sent it there
			try {
				const u = new URL(href);
				u.searchParams.set('open', mode);
				href = u.href;
			} catch (err) {
				// the address as it is
			}
		}
		let w = null;
		try {
			// Finds the window of that name without loading it again, else opens an empty one (of its own when so
			// chosen: the features are used only for a new one)
			w = openNew('', NAME);
		} catch (err) {
			w = null;
		}
		if (!w && features()) {
			// A window of its own refused (pop-up windows blocked for the site): a tab then
			try {
				w = window.open('', NAME);
			} catch (err) {
				w = null;
			}
		}
		if (!w) {
			// Pop-up refused: Inbox in this tab, as before
			location.href = href;
			return;
		}
		let where = '';
		try {
			where = w.location.href;
		} catch (err) {
			where = '';
		}
		let found = false;
		try {
			found = where !== '' && where !== 'about:blank' && new URL(where).pathname === path;
		} catch (err) {
			found = false;
		}
		if (found) {
			w.focus();
			// The browser may refuse without a word (tab in another window, window manager): still hidden a moment
			// later, the user is told where Inbox is
			setTimeout(() => {
				if (hidden(w) && document.visibilityState === 'visible') {
					sayOpen(href);
				}
			}, 300);
			return;
		}
		if (where === 'about:blank' && tabsOfBrowser.length) {
			// A tab of Inbox this page cannot reach: no second one without asking
			w.close();
			sayOpen(href);
			return;
		}
		w.location.href = href;
		w.focus();
	}, true);
})();
