import { Mark } from "./Mark";
import s from "./ui.module.css";

export function Wordmark() {
  return (
    <span className={s.wordmark}>
      <Mark />
      Onpar
    </span>
  );
}
