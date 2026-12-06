import { Link } from "react-router-dom";
import { ArrowUpRight, Users } from "lucide-react";
import { Page } from "../shared/ui";
import { CharacterBadge } from "../shared/CharacterCard";
import "./games.css";
import "./solo.css";
export default function Games() {
  return (
    <Page title="小游戏" eyebrow="PLAY TOGETHER">
      <div className="game-catalog">
        <Link
          to="/games/gomoku"
          className="game-tile"
          aria-label="在线双人五子棋，开始对局"
        >
          <div className="game-mini-board" aria-hidden="true">
            <i className="game-mini-stone black" />
            <i className="game-mini-stone white" />
            <i className="game-mini-stone black" />
            <i className="game-mini-stone white" />
          </div>
          <div className="game-tile-copy">
            <span className="game-kicker">
              <Users size={15} />
              在线双人 · 15 × 15
            </span>
            <h2>五子棋</h2>
            <p>黑白交替，五子连线。</p>
            <span className="game-open">
              开始对局 <ArrowUpRight size={16} />
            </span>
          </div>
          <CharacterBadge character="tomomo" className="game-tile-character" />
        </Link>
        <Link
          to="/games/snake"
          className="game-tile"
          aria-label="单机贪吃蛇，开始游戏"
        >
          <div className="game-snake-art" aria-hidden="true" />
          <div className="game-tile-copy">
            <span className="game-kicker">单机 · 20 × 20</span>
            <h2>贪吃蛇</h2>
            <p>吃食物，长大，避开碰撞。</p>
            <span className="game-open">
              开始游戏 <ArrowUpRight size={16} />
            </span>
          </div>
          <CharacterBadge character="sora" className="game-tile-character" />
        </Link>
        <Link
          to="/games/tetris"
          className="game-tile"
          aria-label="单机俄罗斯方块，开始游戏"
        >
          <div className="game-tetris-art" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="game-tile-copy">
            <span className="game-kicker">单机 · 10 × 20</span>
            <h2>俄罗斯方块</h2>
            <p>移动、旋转，填满一行。</p>
            <span className="game-open">
              开始游戏 <ArrowUpRight size={16} />
            </span>
          </div>
          <CharacterBadge character="hime" className="game-tile-character" />
        </Link>
      </div>
    </Page>
  );
}
