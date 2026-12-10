export function isDocumentationPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '') === '/documentation';
}
