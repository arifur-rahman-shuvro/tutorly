// Google Drive link helper. The app stores only metadata and the link; it can never check Drive permissions.

export type DriveInfo =
  | { ok: true; id: string; type: "file" | "folder" | "doc" | "sheet" | "slides"; url: string; downloadUrl: string | null; warning: string | null }
  | { ok: false; error: string };

const HOSTS = new Set(["drive.google.com", "docs.google.com"]);

export function parseDriveUrl(raw: string): DriveInfo {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, error: "Paste a full Google Drive link (https://drive.google.com/...)." };
  }
  if (u.protocol !== "https:" || !HOSTS.has(u.hostname)) {
    return { ok: false, error: "Only Google Drive or Google Docs links are accepted." };
  }
  const p = u.pathname;
  let m: RegExpMatchArray | null;

  if ((m = p.match(/^\/file\/d\/([\w-]+)/))) {
    return {
      ok: true, id: m[1], type: "file",
      url: `https://drive.google.com/file/d/${m[1]}/view`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${m[1]}`,
      warning: null,
    };
  }
  if ((m = p.match(/^\/(?:drive\/)?(?:u\/\d+\/)?folders\/([\w-]+)/))) {
    return { ok: true, id: m[1], type: "folder", url: `https://drive.google.com/drive/folders/${m[1]}`, downloadUrl: null, warning: null };
  }
  if ((m = p.match(/^\/(document|spreadsheets|presentation)\/d\/([\w-]+)/))) {
    const type = m[1] === "document" ? "doc" : m[1] === "spreadsheets" ? "sheet" : "slides";
    const edit = /\/edit/.test(p);
    return {
      ok: true, id: m[2], type,
      url: `https://docs.google.com/${m[1]}/d/${m[2]}/view`,
      downloadUrl: null,
      warning: edit ? "This was an edit link. It was converted to a view link; make sure the file is shared as Viewer." : null,
    };
  }
  if (p === "/open" || p === "/uc") {
    const id = u.searchParams.get("id");
    if (id && /^[\w-]+$/.test(id)) {
      return {
        ok: true, id, type: "file",
        url: `https://drive.google.com/file/d/${id}/view`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`,
        warning: null,
      };
    }
  }
  return { ok: false, error: "Could not find a file or folder in that link. Use the Share > Copy link option in Drive." };
}
