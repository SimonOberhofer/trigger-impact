// The page of the account: signing in and out, whether everything is saved, deleting it.
import { $, fill } from './dom.js';
import { icon } from './icons.js';
import { esc } from '../util.js';

const SAVED = { saved: 'Saved', saving: 'Saving', away: 'Cannot be reached. It is tried again by itself.' };
const GUEST = 'Your name, colour, loadouts, keys and habits follow you to every computer. Playing never needs an account.';

export class AccountPage {
  constructor(menu) {
    this.menu = menu;
    const { account, sound } = menu,
      dialog = $('eraseDialog');
    $('bAcc').hidden = !account.on;
    $('acPriv').href = SITE + 'privacy.html';
    $('acIn').onclick = () => account.signIn();
    $('acOut').onclick = async () => {
      $('acOut').disabled = true; // what is not saved yet goes first
      await account.signOut();
      $('acOut').disabled = false;
    };
    $('acDel').onclick = () => dialog.showModal();
    $('eraseNo').onclick = () => dialog.close();
    $('eraseYes').onclick = async () => {
      $('eraseYes').disabled = true;
      if (await account.erase()) sound.ui('equip');
      $('eraseYes').disabled = false;
      dialog.close();
    };
    this.draw();
  }
  draw() {
    const { account, set } = this.menu,
      here = account.signedIn,
      row = (name, value) => `<div class="set"><span>${name}</span><b>${esc(value)}</b></div>`;
    fill($('bAcc'), icon('you') + (here ? 'Account' : 'Sign in'));
    fill($('acL'), here ? row('Name', set.name) + row('Settings', SAVED[account.state]) : `<p>${GUEST}</p>`);
    $('acT').textContent = account.trouble;
    $('acIn').hidden = here;
    $('acOut').hidden = $('acDel').hidden = !here;
  }
}
