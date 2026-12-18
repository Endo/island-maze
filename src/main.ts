import './client/styles.css';
import { GameApp } from './client/ui/GameApp';

const root = document.getElementById('app');
if (root) {
  new GameApp(root);
}
