// barnacle.here/wait: the game, and its sound switch
import { waitGame } from './game.js';

const game = waitGame(document.getElementById('game')), sound = document.getElementById('sound');
const show = () => { sound.textContent = game.loud ? 'Sound on' : 'Sound off'; sound.setAttribute('aria-pressed', String(game.loud)); };
sound.addEventListener('click', () => { game.loud = !game.loud; show(); sound.blur(); });
show();
