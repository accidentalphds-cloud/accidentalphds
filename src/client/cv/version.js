/* Raise this when the CV reader gets better: CVs read by an older one are then marked, and can be uploaded again */
export const CV_VERSION = 2;
export const isOldCv = (cv) => Boolean(cv) && !(cv.v >= CV_VERSION);
