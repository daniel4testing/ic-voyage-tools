// Yoweb's trophy page as it really is laid out (read Dec 23, 2026), with made-up pirates.
const box = (title: string, inside: string) => `
  <table border="0" cellpadding="0" cellspacing="0">
  <tr><td bgcolor="#cdcdb4" align="left">
  <center><font size="+1" color="#0052b5"><b>${title}</b></font></center>
  </td></tr>
  <tr><td bgcolor="#cdcdb4" align="left">
  <table border="0" cellpadding="0" cellspacing="10" align="center">
  <tr>${inside}</tr>
  </table>
  </td></tr>
  </table>
<br>`;

export const group = (title: string, trophies: string[]) => box(title, trophies.map((t, i) => `
    <td align="center" valign="top" width="100">
      <!-- trophy bitmaps are fixed 60x60 pixel art and don't upscale cleanly; keep them native -->
      <!--noscale--><img width="60" height="60"
        src="/rsrc/trophies/d/d149${i}f6d.png"><!--/noscale--><br>
      <b>${t}</b>
    </td>`).join("\n"));

export const folded = (pirate: string, n: number) => box("Hidden", `
        <td>
            <center><font size="+1">
                <i><a href="index.wm?pirate=${pirate}&expand=${n}">Show</a></i>
            </font></center>
        </td>`);

export const trophyPage = (pirate: string, ...groups: string[]) => `
<html>
<head>
<title>${pirate}'s Trophy Collection</title>
</head>
<body text="#000000" bgcolor="#C5C7AE" link="#306292">
<center>
<img src="/yoweb/images/header.png" width=510 height=18><br>
  <center><font size="+2"><b>${pirate}'s Trophy Collection</b></font></center>
${groups.join("\n")}
<img src="/yoweb/images/footer.png" width=510 height=18>
</center>
</body>
</html>`;
