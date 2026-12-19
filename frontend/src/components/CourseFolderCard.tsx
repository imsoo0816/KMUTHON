import folder1 from '../assets/archive/folder-1.svg';
import folder2 from '../assets/archive/folder-2.svg';
import folder3 from '../assets/archive/folder-3.svg';
import folder4 from '../assets/archive/folder-4.svg';
import folder5 from '../assets/archive/folder-5.svg';
import folder6 from '../assets/archive/folder-6.svg';
import chevronIcon from '../assets/archive/chevron-right.svg';

/** The six folder colors of the Figma course lists, used in order and repeated. */
const folders = [folder1, folder2, folder3, folder4, folder5, folder6];

/** Use the same archive ordering for the list and course detail. */
export function courseFolderIcon(index: number): string | undefined {
  return index >= 0 ? folders[index % folders.length] : undefined;
}

/**
 * One course row — Figma "아카이브 - 주차별 보기" and the camera course sheet.
 * `index` is the course's place in the name-sorted course list, so a course keeps its color on every screen.
 */
export function CourseFolderCard({ index, name, detail, current, onClick }: { index: number; name: string; detail: string; current?: boolean; onClick: () => void }) {
  return <button type="button" className="course-card" aria-current={current || undefined} onClick={onClick}>
    <img className="course-card-folder" src={courseFolderIcon(index)} alt="" width={44} height={44} />
    <span className="course-card-text">
      <strong>{name}</strong>
      <small>{detail}</small>
    </span>
    <img className="course-card-chevron" src={chevronIcon} alt="" width={14.5} height={8.5} />
  </button>;
}
