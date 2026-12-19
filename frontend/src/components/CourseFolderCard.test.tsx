import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CourseFolderCard, courseFolderIcon } from './CourseFolderCard';

describe('course folder colors', () => {
  it('uses the same icon for each list position and the detail view', () => {
    for (let index = 0; index < 12; index++) {
      const html = renderToStaticMarkup(<CourseFolderCard index={index} name="과목" detail="" onClick={() => {}} />);
      expect(html).toContain(`src="${courseFolderIcon(index)?.replaceAll("'", "&#x27;")}"`);
      expect(courseFolderIcon(index)).toBe(courseFolderIcon(index % 6));
    }
  });
  it('does not assign a color when the course is missing from the archive', () => {
    expect(courseFolderIcon(-1)).toBeUndefined();
  });
});
