// Applies the last-used theme before the app bundle loads so the first paint isn't a flash of
// the wrong colours. ThemeProvider (src/ThemeContext.tsx) writes these keys. External file
// rather than an inline script because the CSP only allows scripts from 'self'.
(function () {
  try {
    var root = document.documentElement;
    var vars = JSON.parse(localStorage.getItem("dinnerparty-theme-vars") || "null");
    if (vars) {
      for (var k in vars) root.style.setProperty(k, vars[k]);
      root.style.backgroundColor = vars["--c-bg"];
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", vars["--c-bg"]);
    }
    var sizes = {
      smallest: "12px",
      small: "14px",
      default: "16px",
      large: "18px",
      largest: "20px",
    };
    var size = sizes[localStorage.getItem("dinnerparty-fontsize") || ""];
    if (size) root.style.fontSize = size;
  } catch (e) {
    // Storage unavailable: the app applies the theme once it loads.
  }
})();
