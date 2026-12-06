import { Link } from "react-router-dom";
import { ArrowUpRight, Users } from "lucide-react";
import { Page } from "../shared/ui";
import { CharacterBadge } from "../shared/CharacterCard";
import "./games.css";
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
      </div>
    </Page>
  );
}
