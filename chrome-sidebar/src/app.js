import {mountApp} from './components/views.js';
import {sharedVault} from './secret-vault.js';
import {unlockInWindow} from './vault-window.js';
import {fullPageForTab} from './site-navigation.js';
// A tab asking for an area belongs on that area's full page, so it leaves
// before any of the panel is built, and nothing below runs on the way out.
const fullPage=await fullPageForTab(location.search);
if(fullPage){location.replace(fullPage);await new Promise(()=>{});}
// The side panel cannot raise the passkey sheet, so every protected section in
// it asks through a small window instead. Configured before any tool asks for
// the shared vault, because the first request is the one that creates it.
sharedVault({unlockElsewhere:unlockInWindow()});
mountApp(document.getElementById('app'));
const {initializeNavigation}=await import('./navigation.js');
initializeNavigation();
await import('./capability-links.js');
// Mount once before attaching feature controllers. Components own presentation;
// controllers own data, events and service integration.
await Promise.all([import('./sidepanel.js'),import('./context-panel.js'),import('./settings.js'),import('./rewards.js')]);
// The home screen reads the saved reminders for the fortnight's birthdays and
// the wallet for what is worth using before the quarter closes.
await import('./home-page.js').then(({mountPanelHome})=>mountPanelHome());

await import('./release-banner.js');
