import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, BookOpen, ChevronDown } from "lucide-react";
import {
  CharacterCard,
  type OrangeJuiceCharacter,
} from "../shared/CharacterCard";

export function GamePage({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow: string;
  children: ReactNode;
}) {
  return (
    <main className="page game-page">
      <header className="game-heading">
        <Link className="game-back" to="/games">
          <ArrowLeft size={16} /> 小游戏
        </Link>
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
        </div>
      </header>
      {children}
    </main>
  );
}

export function GameRules({
  children,
  onOpen,
}: {
  children: ReactNode;
  onOpen?: () => void;
}) {
  const [wide, setWide] = useState(
    () => window.matchMedia("(min-width: 761px)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(min-width: 761px)");
    const change = () => setWide(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return (
    <details className="game-rules" open={wide}>
      <summary onClick={onOpen}>
        <BookOpen size={15} />
        规则与操作
        <ChevronDown size={14} />
      </summary>
      <div>{children}</div>
    </details>
  );
}

export function GameCompanions({
  left = "kai",
  right = "tomomo",
}: {
  left?: OrangeJuiceCharacter;
  right?: OrangeJuiceCharacter;
}) {
  return (
    <div className="game-companions" aria-hidden="true">
      <CharacterCard character={left} />
      <img src="/media/tabletop-die.svg" alt="" />
      <CharacterCard character={right} />
    </div>
  );
}
