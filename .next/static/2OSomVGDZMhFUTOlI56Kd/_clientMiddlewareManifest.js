self.__MIDDLEWARE_MATCHERS = [
  {
    "regexp": "^(?:\\/(_next\\/data\\/[^/]{1,}))?(?:\\/((?!_next\\/static|_next\\/image|brand\\/|app\\/|sw.js|offline.html|manifest.webmanifest|api\\/app-downloads\\/upload|icon.png|apple-icon.png|opengraph-image|twitter-image|favicon.ico|robots.txt).*))(\\.json|\\.rsc|\\.segments\\/.+\\.segment\\.rsc)?[\\/#\\?]?$",
    "originalSource": "/((?!_next/static|_next/image|brand/|app/|sw.js|offline.html|manifest.webmanifest|api/app-downloads/upload|icon.png|apple-icon.png|opengraph-image|twitter-image|favicon.ico|robots.txt).*)"
  }
];self.__MIDDLEWARE_MATCHERS_CB && self.__MIDDLEWARE_MATCHERS_CB()