/* SATARCO website: the 3D gas turbine. Own file, no dependencies. Loaded only on pages that show the model. */
(function () {
  "use strict";
  var doc = document;
  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }

  /* Gas turbine, 3D. A small WebGL renderer without dependencies: the generator supplies section polygons (x, radius),
     blade rows and burners; here they become bodies of revolution. The stator is cut along the rotor axis and only its
     rear half is built, as an upper and a lower quarter that lift apart when their zone is selected. The rotor is whole
     and turns. Without WebGL the SVG half-section underneath stays visible. */
  $$("[data-gp]").forEach(function (stage) {
    var canvas = $(".gp-canvas", stage), btn = $(".gp-toggle", stage), names = $(".gp-names", stage), M;
    try { M = JSON.parse($(".gp-model", stage).textContent); } catch (err) { stage.classList.add("nogl"); return; }
    var gl = canvas && canvas.getContext && (canvas.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: true }) || canvas.getContext("experimental-webgl"));
    if (!gl || !M) { stage.classList.add("nogl"); return; }
    var D = Math.PI / 180;
    var MAT = {            /* sRGB colour, metalness, roughness */
      casing: [[0.6, 0.62, 0.66], 0.2, 0.7], cut: [[0.6, 0.61, 0.63], 0.5, 0.5], rotor: [[0.5, 0.51, 0.53], 1, 0.24], babbitt: [[0.55, 0.56, 0.58], 0.8, 0.4],
      blade: [[0.76, 0.77, 0.79], 0.82, 0.34], bladeb: [[0.5, 0.46, 0.3], 0.65, 0.38], vaneb: [[0.36, 0.36, 0.3], 0.8, 0.5], vane: [[0.4, 0.42, 0.46], 0.8, 0.5], tblade: [[0.4, 0.41, 0.43], 0.7, 0.5],
      tvane: [[0.7, 0.69, 0.65], 0, 0.75], carrier: [[0.42, 0.43, 0.45], 0.4, 0.6], liner: [[0.3, 0.31, 0.33], 0.7, 0.4],
      dark: [[0.07, 0.07, 0.08], 0.4, 0.5], tbc: [[0.76, 0.74, 0.67], 0, 0.7], tvane4: [[0.45, 0.46, 0.48], 0.7, 0.5], ceramic: [[0.78, 0.77, 0.72], 0, 0.8], burner: [[0.58, 0.59, 0.61], 0.8, 0.4], bolt: [[0.3, 0.31, 0.33], 0.9, 0.42], lining: [[0.5, 0.12, 0.09], 0.1, 0.65], brass: [[0.74, 0.6, 0.32], 0.9, 0.34],
      imp: [[0.36, 0.37, 0.4], 0.9, 0.36], sleeve: [[0.2, 0.3, 0.52], 0.75, 0.38], diaph: [[0.5, 0.52, 0.56], 0.25, 0.68]
    };
    /* ---- geometry ---- */
    function Mesh() { this.v = []; }
    Mesh.prototype.tri = function (a, b, c, na, nb, nc) { this.v.push(a[0], a[1], a[2], na[0], na[1], na[2], b[0], b[1], b[2], nb[0], nb[1], nb[2], c[0], c[1], c[2], nc[0], nc[1], nc[2]); };
    Mesh.prototype.flat = function (a, b, c) {
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
      n = [n[0] / l, n[1] / l, n[2] / l]; this.tri(a, b, c, n, n, n);
    };
    Mesh.prototype.quad = function (a, b, c, d) { this.flat(a, b, c); this.flat(a, c, d); };
    function ring(x, r, phi) { return [x, r * Math.cos(phi), r * Math.sin(phi)]; }
    function area(p) { var a = 0, i, j; for (i = 0; i < p.length; i++) { j = (i + 1) % p.length; a += p[i][0] * p[j][1] - p[j][0] * p[i][1]; } return a / 2; }
    function earclip(p) {                      /* triangulate a simple polygon, returns index triples */
      var idx = p.map(function (_, i) { return i; }), out = [], ccw = area(p) > 0, guard = 0;
      function cross(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
      function inside(a, b, c, q) { var d1 = cross(a, b, q), d2 = cross(b, c, q), d3 = cross(c, a, q); return ccw ? (d1 >= 0 && d2 >= 0 && d3 >= 0) : (d1 <= 0 && d2 <= 0 && d3 <= 0); }
      while (idx.length > 3 && guard++ < 4000) {
        var done = false;
        for (var i = 0; i < idx.length; i++) {
          var ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], c = cross(p[ia], p[ib], p[ic]);
          if (ccw ? c <= 1e-9 : c >= -1e-9) continue;
          var ear = true;
          for (var k = 0; k < idx.length; k++) { var q = idx[k]; if (q === ia || q === ib || q === ic) continue; if (inside(p[ia], p[ib], p[ic], p[q])) { ear = false; break; } }
          if (ear) { out.push([ia, ib, ic]); idx.splice(i, 1); done = true; break; }
        }
        if (!done) idx.splice(0, 1);
      }
      if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
      return out;
    }
    function lathe(mesh, cap, poly, p0, p1, segs, caps) {
      var n = poly.length, sgn = area(poly) > 0 ? 1 : -1, en = [], i, j, k;
      for (i = 0; i < n; i++) { var a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dr = b[1] - a[1], l = Math.sqrt(dx * dx + dr * dr) || 1; en.push([sgn * dr / l, -sgn * dx / l]); }
      function vn(e, end) {                      /* smooth across gentle bends, keep hard edges */
        var o = en[(e + (end ? 1 : n - 1)) % n], m = en[e];
        if (o[0] * m[0] + o[1] * m[1] < 0.9) return m;
        var x = o[0] + m[0], r = o[1] + m[1], l = Math.sqrt(x * x + r * r) || 1; return [x / l, r / l];
      }
      for (i = 0; i < n; i++) {
        var A = poly[i], B = poly[(i + 1) % n];
        if (A[1] < 0.01 && B[1] < 0.01) continue;
        var na = vn(i, 0), nb = vn(i, 1);
        for (j = 0; j < segs; j++) {
          var f0 = p0 + (p1 - p0) * j / segs, f1 = p0 + (p1 - p0) * (j + 1) / segs;
          var a0 = ring(A[0], A[1], f0), a1 = ring(A[0], A[1], f1), b0 = ring(B[0], B[1], f0), b1 = ring(B[0], B[1], f1);
          var nA0 = ring(na[0], na[1], f0), nA1 = ring(na[0], na[1], f1), nB0 = ring(nb[0], nb[1], f0), nB1 = ring(nb[0], nb[1], f1);
          mesh.tri(a0, b0, b1, nA0, nB0, nB1); mesh.tri(a0, b1, a1, nA0, nB1, nA1);
        }
      }
      if (caps) {
        var tris = earclip(poly);
        [p0, p1].forEach(function (f, w) {
          var nn = [0, -Math.sin(f) * (w ? 1 : -1), Math.cos(f) * (w ? 1 : -1)];
          for (k = 0; k < tris.length; k++) cap.tri(ring(poly[tris[k][0]][0], poly[tris[k][0]][1], f), ring(poly[tris[k][1]][0], poly[tris[k][1]][1], f), ring(poly[tris[k][2]][0], poly[tris[k][2]][1], f), nn, nn, nn);
        });
      }
    }
    function blade(mesh, row, phi, thick, camber, plat, taper) {   /* twisted, tapered airfoil: x, width, hub radii, tip radii, count, stagger hub/tip */
      var er = [0, Math.cos(phi), Math.sin(phi)], et = [0, -Math.sin(phi), Math.cos(phi)], xc = row[0] + row[1] / 2, w = row[1];
      var NS = 4, NC = 7, NP = 2 * NC, G = [], N = [], i, j;
      for (j = 0; j <= NS; j++) {
        var f = j / NS, st = (row[7] + (row[8] - row[7]) * f) * D, rL = row[2] + (row[4] - row[2]) * f, rT = row[3] + (row[5] - row[3]) * f, tk = Math.max(thick * w * (1 - (taper || 0.2) * f), Math.min(0.7, thick * w));
        G.push([]); N.push([]);
        for (i = 0; i < NP; i++) {
          var u = i <= NC ? i / NC : (NP - i) / NC, side = i <= NC ? 1 : -1, ax = (u - 0.5) * w, r = rL + (rT - rL) * u;
          var tang = ax * Math.tan(st) + (st > 0 ? 1 : st < 0 ? -1 : 0) * camber * w * 4 * u * (1 - u) + side * tk * 2.6 * Math.sqrt(u) * (1 - u);
          G[j].push([xc + ax, er[1] * r + et[1] * tang, er[2] * r + et[2] * tang]); N[j].push([0, 0, 0]);
        }
      }
      function fn(a, b, c) { var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; }
      for (j = 0; j < NS; j++) for (i = 0; i < NP; i++) {
        var i2 = (i + 1) % NP, n = fn(G[j][i], G[j][i2], G[j + 1][i2]);
        [N[j][i], N[j][i2], N[j + 1][i2], N[j + 1][i]].forEach(function (q) { q[0] += n[0]; q[1] += n[1]; q[2] += n[2]; });
      }
      for (j = 0; j <= NS; j++) for (i = 0; i < NP; i++) { var q = N[j][i], l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) || 1; q[0] /= l; q[1] /= l; q[2] /= l; }
      for (j = 0; j < NS; j++) for (i = 0; i < NP; i++) {
        var k2 = (i + 1) % NP;
        mesh.tri(G[j][i], G[j][k2], G[j + 1][k2], N[j][i], N[j][k2], N[j + 1][k2]); mesh.tri(G[j][i], G[j + 1][k2], G[j + 1][i], N[j][i], N[j + 1][k2], N[j + 1][i]);
      }
      for (i = 1; i < NP - 1; i++) mesh.flat(G[NS][0], G[NS][i], G[NS][i + 1]);          /* tip */
      if (plat) {                                /* root platform seated on the disc rim, skewed with the stagger */
        var x0 = xc - w * 0.58, x1 = xc + w * 0.58, hw = Math.PI * row[2] / row[6] * 0.78, sk = Math.tan(row[7] * D) * w * 0.5, h = plat;
        var Q = function (x, r, t) { return [x, er[1] * r + et[1] * t, er[2] * r + et[2] * t]; };
        var a0 = Q(x0, row[2] - 1.2, -sk - hw), a1 = Q(x0, row[2] - 1.2, -sk + hw), a2 = Q(x1, row[3] - 1.2, sk + hw), a3 = Q(x1, row[3] - 1.2, sk - hw);
        var b0 = Q(x0, row[2] + h, -sk - hw), b1 = Q(x0, row[2] + h, -sk + hw), b2 = Q(x1, row[3] + h, sk + hw), b3 = Q(x1, row[3] + h, sk - hw);
        mesh.quad(b0, b1, b2, b3); mesh.quad(a0, a1, b1, b0); mesh.quad(a1, a2, b2, b1); mesh.quad(a2, a3, b3, b2); mesh.quad(a3, a0, b0, b3);
      }
    }
    function box(mesh, b) {
      function P(i, j, k) { return [b[i], b[2 + j], b[4 + k]]; }
      mesh.quad(P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0)); mesh.quad(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1));
      mesh.quad(P(0, 0, 0), P(0, 1, 0), P(0, 1, 1), P(0, 0, 1)); mesh.quad(P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1));
      mesh.quad(P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1)); mesh.quad(P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1));
    }
    function burner(mesh, b, phi) {              /* cylinder along the burner axis, placed at angle phi */
      var er = [0, Math.cos(phi), Math.sin(phi)], et = [0, -Math.sin(phi), Math.cos(phi)];
      var o = [-b.n[0], -b.n[1] * er[1], -b.n[1] * er[2]], C = [b.c[0], b.c[1] * er[1], b.c[1] * er[2]];
      var v = [o[1] * et[2] - o[2] * et[1], o[2] * et[0] - o[0] * et[2], o[0] * et[1] - o[1] * et[0]], P = b.prof, seg = b.seg || 12, i, j, q, C0 = C, nl = b.lat ? b.lat[1] : 1;
      function pos(a, rho, th) { var c = Math.cos(th), s = Math.sin(th); return [C[0] + a * o[0] + rho * (c * et[0] + s * v[0]), C[1] + a * o[1] + rho * (c * et[1] + s * v[1]), C[2] + a * o[2] + rho * (c * et[2] + s * v[2])]; }
      for (q = 0; q < nl; q++) {                 /* lat: [radius, count] = a ring of copies around the axis, e.g. the studs of a burner flange */
        if (b.lat) { var lc = b.lat[0] * Math.cos(q / nl * 6.2832), ls = b.lat[0] * Math.sin(q / nl * 6.2832); C = [C0[0] + lc * et[0] + ls * v[0], C0[1] + lc * et[1] + ls * v[1], C0[2] + lc * et[2] + ls * v[2]]; }
        for (i = 0; i < P.length - 1; i++) for (j = 0; j < seg; j++) {
          var t0 = j / seg * 6.2832, t1 = (j + 1) / seg * 6.2832;
          mesh.quad(pos(P[i][0], P[i][1], t0), pos(P[i + 1][0], P[i + 1][1], t0), pos(P[i + 1][0], P[i + 1][1], t1), pos(P[i][0], P[i][1], t1));
        }
        var last = P[P.length - 1], first = P[0];
        for (j = 0; j < seg; j++) mesh.flat(pos(last[0], 0, 0), pos(last[0], last[1], j / seg * 6.2832), pos(last[0], last[1], (j + 1) / seg * 6.2832));
        if (b.lat) for (j = 0; j < seg; j++) mesh.flat(pos(first[0], 0, 0), pos(first[0], first[1], j / seg * 6.2832), pos(first[0], first[1], (j + 1) / seg * 6.2832));
      }
      return o;
    }
    /* draw items: {mesh, cap, mat, zone, e, dx, quarter (1 upper, -1 lower, 0 none), rot, out (burner axis)} */
    var items = [], roots = null;
    function item(o) { o.mesh = new Mesh(); o.cap = new Mesh(); items.push(o); return o; }
    M.parts.forEach(function (p) {
      var q, it, i, r, n, k;
      if (p.k === "l") {
        if (p.oy) {                             /* pipe beside the axis: turned about a line parallel to it at height oy, rear half, moves with the upper quarter */
          it = item({ mat: p.m, zone: p.z, e: p.e, dx: 0, quarter: 1 }); lathe(it.mesh, it.cap, p.p, Math.PI, 6.28319, 28, true);
          [it.mesh.v, it.cap.v].forEach(function (v) { for (i = 1; i < v.length; i += 6) v[i] += p.oy; });
        } else if (p.g === "rot") { it = item({ mat: p.m, rot: 1, zone: "", e: 0, dx: 0, quarter: 0 }); lathe(it.mesh, it.cap, p.p, 0, 6.28319, 96, false); }
        else for (q = 0; q < 2; q++) { it = item({ mat: p.m, zone: p.z, e: p.e, dx: p.dx, quarter: q ? -1 : 1 }); lathe(it.mesh, it.cap, p.p, q ? Math.PI : 1.5 * Math.PI, q ? 1.5 * Math.PI : 2 * Math.PI - (p.cut || 0), 30, true); }   /* cut: the shell stays open under a nozzle */
      } else if (p.k === "b") {
        if (p.g === "rot") { it = item({ mat: p.m, rot: 1, zone: "", e: 0, dx: 0, quarter: 0 }); var itb = it; for (i = 0; i < p.rows.length; i++) { r = p.rows[i]; n = r[6]; for (k = 0; k < n; k++) blade(itb.mesh, r, k / n * 6.28319 + i * 0.13, p.tk ? p.tk[i] : 0.085, /^t/.test(p.m) ? -0.28 : 0.09, /^t/.test(p.m) ? 1.4 : 0.8, p.m === "tblade" ? 0.5 : p.m === "tbc" ? 0.25 : 0.2);
            if (p.root) {                          /* blade root ends on both faces of the disc rim: dark outline, bright root, pin */
              var rt = roots || (roots = [item({ mat: "bolt", rot: 1, zone: "", e: 0, dx: 0, quarter: 0 }), item({ mat: "blade", rot: 1, zone: "", e: 0, dx: 0, quarter: 0 })]);
              var dep = p.root[0][i], lip = p.root[1], plate = p.root[2];
              for (k = 0; k < n; k++) {
                var ph = k / n * 6.28319 + i * 0.13, er = [0, Math.cos(ph), Math.sin(ph)], et = [0, -Math.sin(ph), Math.cos(ph)], sk = Math.tan(r[7] * D) * r[1] * 0.5;
                [[r[0] - lip, r[2], -sk, -1], [r[0] + r[1] + lip, r[3], sk, 1]].forEach(function (f) {
                  var pit = 6.28319 * f[1] / n, r0 = f[1] - dep + 0.5, r1 = f[1] - 0.3, nn = [f[3], 0, 0], rm = (r0 + r1) / 2;
                  var Q = function (o, rr, t) { return [f[0] + f[3] * o, er[1] * rr + et[1] * (t + f[2]), er[2] * rr + et[2] * (t + f[2])]; };
                  var quad = function (m, o, ra, rb, wa, wb) { var a = Q(o, ra, -wa), b = Q(o, ra, wa), c = Q(o, rb, wb), d = Q(o, rb, -wb); m.tri(a, b, c, nn, nn, nn); m.tri(a, c, d, nn, nn, nn); };
                  if (plate) { quad(rt[0].mesh, 0.34, rm - 0.7, rm + 0.7, 0.7, 0.7); return; }
                  quad(rt[0].mesh, 0.12, r0, r1, pit * 0.3, pit * 0.19);
                  quad(rt[1].mesh, 0.24, r0 + 0.45, r1 - 0.35, pit * 0.3 - 0.45, pit * 0.19 - 0.4);
                  if (dep > 4.5) quad(rt[0].mesh, 0.36, rm - 0.55, rm + 0.55, 0.55, 0.55);
                });
              }
            }
          }
        }
        else for (q = 0; q < 2; q++) {
          it = item({ mat: p.m, zone: p.z, e: p.e, dx: 0, quarter: q ? -1 : 1 });
          for (i = 0; i < p.rows.length; i++) { r = p.rows[i]; n = Math.max(2, Math.round(r[6] / 4)); for (k = 0; k < n; k++) blade(it.mesh, r, (q ? Math.PI : 1.5 * Math.PI) + (k + 0.5) / n * Math.PI / 2, p.thick || (p.tk ? p.tk[i] : 0.085), /^t/.test(p.m) ? -0.2 : 0.07); }
        }
      } else if (p.k === "p") {                  /* prism: outline in (x, y), extruded from z0 to z1 */
        it = item({ mat: p.m, zone: p.zn || "", e: p.e || 0, dx: 0, quarter: p.zn ? 1 : 0, sup: p.an || p.rot || p.zn ? 0 : 1, anim: p.an, rot: p.rot });
        var pp = p.p, tr = earclip(pp), z0 = p.z[0], z1 = p.z[1], axx = p.ax === "x";
        var V3 = function (q, w) { return axx ? [w, q[1], q[0]] : [q[0], q[1], w]; };       /* outline in (x, y) along z, or in (z, y) along x */
        for (i = 0; i < pp.length; i++) { var pa = pp[i], pb = pp[(i + 1) % pp.length]; it.mesh.quad(V3(pa, z0), V3(pb, z0), V3(pb, z1), V3(pa, z1)); }
        for (i = 0; i < tr.length; i++) { var t = tr[i]; it.mesh.flat(V3(pp[t[0]], z1), V3(pp[t[1]], z1), V3(pp[t[2]], z1)); it.mesh.flat(V3(pp[t[0]], z0), V3(pp[t[1]], z0), V3(pp[t[2]], z0)); }
      } else if (p.k === "v") {                  /* nozzle: section (radius, y) turned about a vertical axis at x, rear half only, moves with the upper quarter */
        var sy = p.dn ? -1 : 1;                  /* dn: the same fitting on the underside */
        it = item({ mat: p.m, zone: p.z, e: p.e, dx: 0, quarter: sy, anim: p.an });
        var tm = new Mesh(), tc = new Mesh();
        lathe(tm, tc, p.p.map(function (c) { return [c[1], c[0]]; }), p.full ? 0 : Math.PI, 2 * Math.PI, p.full ? 48 : 28, !p.full);
        [[tm, it.mesh], [tc, it.cap]].forEach(function (pr) { var s = pr[0].v, d = pr[1].v; for (i = 0; i < s.length; i += 6) d.push(p.x + s[i + 1], sy * s[i], s[i + 2], s[i + 4], sy * s[i + 3], s[i + 5]); });
      } else if (p.k === "x") { it = item({ mat: p.m, zone: "", e: 0, dx: 0, quarter: 0, sup: 1 }); box(it.mesh, p.b);
      } else if (p.k === "u") {
        n = Math.round(p.count / 2);
        if (!p.out) {                           /* fixed fittings: one item per quarter */
          var qa = item({ mat: p.m, zone: p.z, e: p.e, dx: 0, quarter: -1 }), qb = item({ mat: p.m, zone: p.z, e: p.e, dx: 0, quarter: 1 });
          for (k = 0; k < n + (p.al ? 1 : 0); k++) { var ph = Math.PI + (k + (p.al ? 0 : 0.5)) / n * Math.PI; burner(ph >= 1.5 * Math.PI ? qb.mesh : qa.mesh, p, ph); }   /* al: at the burner angles */
        } else for (k = 0; k <= n; k++) { var phi = Math.PI + k / n * Math.PI; it = item({ mat: p.m, zone: p.z, e: p.e, dx: 0, quarter: phi >= 1.5 * Math.PI ? 1 : -1 }); it.out = burner(it.mesh, p, phi); it.outLen = p.out; if (p.oa) it.out = [-p.oa[0], -p.oa[1] * Math.cos(phi), -p.oa[1] * Math.sin(phi)]; }   /* oa: fitted to a burner, travels along the burner axis */
      }
    });
    function buffer(mesh) { if (!mesh.v.length) return null; var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.v), gl.STATIC_DRAW); return { b: b, n: mesh.v.length / 6 }; }
    items.forEach(function (it) { it.buf = buffer(it.mesh); it.capBuf = buffer(it.cap); it.mesh = it.cap = null; });
    /* ---- shaders: metal/roughness shading, studio environment, shadow map from the key light, fine surface noise ---- */
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { if (window.console) console.warn(gl.getShaderInfoLog(s)); return null; } return s; }
    function program(vsrc, fsrc, names) {
      var v = sh(gl.VERTEX_SHADER, vsrc), f = sh(gl.FRAGMENT_SHADER, fsrc); if (!v || !f) return null;
      var p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f);
      gl.bindAttribLocation(p, 0, "aP"); gl.bindAttribLocation(p, 1, "aN"); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      var u = { p: p }; names.forEach(function (k) { u[k] = gl.getUniformLocation(p, k); }); return u;
    }
    var PREC = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
    var SHADOW = [
      "uniform sampler2D uSM;uniform float uSMon;uniform float uTexel;varying vec4 vL;",
      /* 12 taps on a spiral disc, turned by a per-pixel angle: soft penumbra without the steps of a fixed grid */
      "float shadow(float bias,float rad){if(uSMon<0.5)return 1.0;vec3 c=vL.xyz/vL.w*0.5+0.5;if(c.x<0.0||c.x>1.0||c.y<0.0||c.y>1.0||c.z>1.0)return 1.0;",
      "float an=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));vec2 e=vec2(cos(an),sin(an))*uTexel*rad;mat2 R=mat2(e.x,e.y,-e.y,e.x);float s=0.0;",
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (i) { var r = Math.sqrt((i + 0.5) / 12), t = i * 2.39996; return "s+=step(c.z-bias,texture2D(uSM,c.xy+R*vec2(" + (r * Math.cos(t)).toFixed(4) + "," + (r * Math.sin(t)).toFixed(4) + ")).r);"; }).join(""),
      "return s/12.0;}"].join("");
    var VS = "attribute vec3 aP;attribute vec3 aN;uniform mat4 uVP;uniform mat4 uM;uniform mat4 uLVP;varying vec3 vP;varying vec3 vN;varying vec3 vO;varying vec4 vL;void main(){vec4 w=uM*vec4(aP,1.0);vP=w.xyz;vO=aP;vN=mat3(uM)*aN;vL=uLVP*w;gl_Position=uVP*w;}";
    var FS = PREC + [
      "varying vec3 vP;varying vec3 vN;varying vec3 vO;uniform vec3 uEye;uniform vec3 uCol;uniform float uMetal;uniform float uRough;uniform float uFade;uniform float uKind;uniform float uCav;uniform float uDeco;", SHADOW,
      "float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}",
      "float vn(vec3 p){vec3 i=floor(p);vec3 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}",
      /* photo studio: light floor, dark horizon and walls, and strip lights that run parallel to the rotor axis. On a body of
         revolution they become the long hard streaks of turned steel. a = angle of the reflection about the axis, 0 = towards the camera */
      "float bd(float a,float c,float h,float s){return 1.0-smoothstep(h,h+s,abs(a-c));}",
      "vec3 env(vec3 r,float ro){float y=r.y;float a=atan(y,r.z);float w=0.03+0.55*ro;",
      "vec3 c=mix(vec3(0.74,0.76,0.8),vec3(0.07,0.075,0.09)+0.3*ro,smoothstep(-0.22-0.2*ro,-0.03+0.1*ro,y));c=mix(c,vec3(0.3,0.32,0.36),smoothstep(0.02,0.4+0.3*ro,y));",
      "c*=mix(0.45,1.0,smoothstep(-0.7,0.15,r.z));float xw=smoothstep(-0.95,-0.6,r.x)*(1.0-smoothstep(0.5,0.9,r.x));",
      "c+=vec3(2.3,2.36,2.45)*bd(a,1.12,0.3,w)*xw*(1.0-0.5*ro);c+=vec3(1.7)*bd(a,0.4,0.035,w)*(1.0-0.75*ro);c+=vec3(1.1,1.12,1.16)*bd(a,-0.62,0.09,w)*xw*(1.0-0.6*ro);c+=vec3(0.5,0.51,0.54)*bd(a,-0.1,0.13,w+0.08)*smoothstep(0.0,0.4,r.z);",
      "c+=vec3(1.0,0.98,0.94)*smoothstep(0.9-0.3*ro,0.985,dot(r,normalize(vec3(0.78,0.28,0.56))))*(1.0-0.6*ro);return c;}",
      "float ggx(vec3 n,vec3 v,vec3 l,float a){vec3 h=normalize(v+l);float nh=max(dot(n,h),0.0);float a2=a*a;float d=nh*nh*(a2-1.0)+1.0;return a2/(3.1416*d*d)*max(dot(n,l),0.0)*0.25;}",
      "void main(){vec3 n=normalize(vN);vec3 v=normalize(uEye-vP);",
      "float nr=dot(n,normalize(vec3(0.0,vP.y,vP.z+0.001)));float ao=mix(1.0,0.4,max(-nr,0.0));",
      /* the half shell behind the section plane shuts out the room: the deeper a surface lies in it, the less ambient light it gets */
      "float cav=uCav*clamp(-vP.z/150.0,0.0,1.0)*(1.0-smoothstep(0.0,0.6,nr))*smoothstep(150.0,280.0,vP.x)*(1.0-smoothstep(860.0,1000.0,vP.x));ao*=1.0-0.72*cav;if(dot(n,v)<0.0)n=-n;",
      "vec3 col=uCol;float ro=uRough;float n1=vn(vO*0.3);float n2=vn(vO*1.7);col*=0.94+0.12*n1;",
      "if(uKind>0.5&&uKind<1.5){col*=0.9+0.2*n2;ro=clamp(ro+0.16*(n2-0.5),0.05,1.0);n=normalize(n+0.09*(vec3(vn(vO*1.3+7.0),vn(vO*1.3+19.0),vn(vO*1.3+31.0))-0.5));}",
      "if(uKind>1.5&&uKind<2.5){float rq=length(vO.yz);float q=abs(n.x)<0.5?vO.x:rq;float t=vn(vec3(q*2.6,3.0,5.0));ro=clamp(ro*(0.55+0.9*t),0.04,1.0);col*=0.9+0.2*vn(vec3(q*0.45,9.0,2.0));",
      /* turned finish: each tool pass tilts the surface a little along the feed, so the streaks break into bands */
      "float tl=0.13*(vn(vec3(q*0.9,1.0,7.0))-0.5)+0.035*(vn(vec3(q*6.0,2.0,3.0))-0.5);if(abs(n.x)<0.5)n=normalize(n+vec3(tl,0.0,0.0));else n=normalize(n+tl*vec3(0.0,vP.y,vP.z)/max(rq,1.0));",
      "if(uDeco>0.5){if(vO.x>264.0&&vO.x<560.0&&abs(n.x)<0.5)col*=0.84+0.16*step(0.5,fract(vO.x*1.1));if(abs(n.x)<0.5)col*=0.25+0.75*smoothstep(1.2,1.6,length(vec2(vO.x-600.0,(fract(atan(vO.z,vO.y)*3.8197)-0.5)*19.9)));if(n.x<-0.5&&vO.x<63.0)col*=0.25+0.75*smoothstep(2.6,3.1,length(vec2(length(vO.yz)-31.0,(fract(atan(vO.z,vO.y)*2.5465)-0.5)*12.17)));}}",
      "if(uKind>2.5&&uKind<3.5){col*=0.88+0.24*vn(vec3((vO.x+length(vO.yz))*2.2,1.0,1.0));}",
      "if(uKind>3.5){vec2 g=vec2(vO.x/24.0,atan(vO.z,vO.y)*7.639);vec2 fg=abs(fract(g)-0.5);float ln=smoothstep(0.465,0.495,max(fg.x,fg.y));float dt=1.0-smoothstep(0.03,0.05,length(fg*vec2(1.0,0.8)));col*=(0.94+0.1*h3(vec3(floor(g),1.0)))*(1.0-0.3*ln)*(1.0-0.45*dt);}",
      "vec3 l1=normalize(vec3(-0.45,0.8,0.65));vec3 l2=normalize(vec3(0.72,0.22,0.62));float nl=max(dot(n,l1),0.0);",
      "float s=shadow(0.0016+0.004*(1.0-nl),1.4);float a=max(ro*ro,0.003);",
      "vec3 f0=mix(vec3(0.04),col,uMetal);float nv=max(dot(n,v),0.0);vec3 fr=f0+(max(vec3(1.0-ro),f0)-f0)*pow(1.0-nv,5.0);",
      "vec3 hemi=mix(vec3(0.2,0.21,0.24),vec3(0.62,0.64,0.68),n.y*0.5+0.5);",
      "vec3 c=col*(1.0-uMetal)*(hemi*ao+vec3(1.5)*nl*s*(1.0-0.5*cav)+vec3(0.38)*max(dot(n,l2),0.0)*(1.0-0.7*cav));",
      "c+=fr*env(reflect(-v,n),ro)*ao*mix(0.5,1.0,s)*mix(1.0,0.55,ro*(1.0-uMetal));",
      "c+=fr*(ggx(n,v,l1,a)*4.2*s+ggx(n,v,l2,a)*1.1);c+=col*uMetal*hemi*ro*0.3*ao;",
      "c=clamp((c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14),0.0,1.0);c=pow(c,vec3(0.4545));c=mix(c,vec3(0.93,0.94,0.96),uFade);gl_FragColor=vec4(c,1.0);}"].join("\n");
    var prog = program(VS, FS, ["uVP", "uM", "uLVP", "uEye", "uCol", "uMetal", "uRough", "uFade", "uKind", "uCav", "uDeco", "uSM", "uSMon", "uTexel"]);
    if (!prog) { stage.classList.add("nogl"); return; }
    var depthProg = program("attribute vec3 aP;attribute vec3 aN;uniform mat4 uLVP;uniform mat4 uM;void main(){gl_Position=uLVP*uM*vec4(aP,1.0);}", "precision mediump float;void main(){gl_FragColor=vec4(1.0);}", ["uLVP", "uM"]);
    var floorProg = program("attribute vec3 aP;attribute vec3 aN;uniform mat4 uVP;uniform mat4 uLVP;varying vec4 vL;varying vec3 vP;void main(){vec4 w=vec4(aP,1.0);vP=aP;vL=uLVP*w;gl_Position=uVP*w;}",
      PREC + SHADOW + ["varying vec3 vP;uniform vec3 uC;uniform vec4 uB1;uniform vec4 uB2;uniform float uH;",
        "float pad(vec4 b){return exp(-length(max(abs(vP.xz-b.xy)-b.zw,0.0))/9.0);}",
        "void main(){float s=1.0-shadow(0.002,9.0);float f=1.0-smoothstep(0.55,1.0,length((vP.xz-uC.xz)/vec2(820.0,560.0)));",
        /* under the body the floor sees less of the room; around the base plates the shadow is tight and dark */
        "float d=length(vec2(max(max(190.0-vP.x,vP.x-960.0),0.0)/0.45,(vP.z+105.0)/0.36));float amb=0.17*(1.0-smoothstep(30.0,340.0,d));float ct=0.42*max(pad(uB1),pad(uB2));",
        "float a=(1.0-(1.0-0.3*s)*(1.0-amb)*(1.0-ct))*f*smoothstep(0.0,0.03*uH,gl_FragCoord.y);gl_FragColor=vec4(vec3(0.016,0.05,0.2)*a,a);}"].join(""),
      ["uVP", "uLVP", "uSM", "uSMon", "uTexel", "uC", "uB1", "uB2", "uH"]);
    /* the supports mirrored in the floor, fading with depth: reads as a satin floor at almost no cost */
    var reflProg = program("attribute vec3 aP;attribute vec3 aN;uniform mat4 uVP;uniform float uFy;varying float vD;void main(){vD=uFy-aP.y;gl_Position=uVP*vec4(aP.x,2.0*uFy-aP.y,aP.z,1.0);}",
      PREC + "varying float vD;uniform float uH;void main(){float a=0.2*(1.0-smoothstep(0.0,48.0,-vD))*smoothstep(0.0,0.03*uH,gl_FragCoord.y);gl_FragColor=vec4(vec3(0.03,0.05,0.12)*a,a);}", ["uVP", "uFy", "uH"]);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);
    /* shadow map: a depth texture rendered from the key light */
    var SM = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE)), smTex = null, smFbo = null;
    if (depthProg && floorProg && gl.getExtension("WEBGL_depth_texture")) {
      smTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, smTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, SM, SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var smCol = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, smCol);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SM, SM, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      smFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, smFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, smCol, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, smTex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { smFbo = null; smTex = null; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    /* ---- camera (column-major 4x4) ---- */
    function mul(a, b) { var o = new Float32Array(16), i, j, k; for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) { var s = 0; for (k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
    function persp(fov, asp, n, f) { var t = 1 / Math.tan(fov / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; }
    function look(e, c) {
      var z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]], l = Math.sqrt(z[0] * z[0] + z[1] * z[1] + z[2] * z[2]); z = [z[0] / l, z[1] / l, z[2] / l];
      var x = [z[2], 0, -z[0]]; l = Math.sqrt(x[0] * x[0] + x[2] * x[2]); x = [x[0] / l, 0, x[2] / l];
      var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1]);
    }
    /* mid: the middle of the machine, where light and floor are anchored. centre: where the camera looks. 54 to the left of mid gives the picture
       (bell mouth on the left, exhaust flange on the right) equal margins; -4.5 leaves the front base plate 2.3 % above the lower edge */
    var CAM = M.cam || {}, ASPECT = 1110 / 640, mid = [(M.span[0] + M.span[1]) / 2 + 4, 0, 0], centre = [CAM.cx || mid[0] - 54, CAM.cy || -4.5, 0], yaw = -22 * D, pitch = 12 * D, dist = CAM.dist || 1640;
    var eye = [centre[0] + dist * Math.sin(yaw) * Math.cos(pitch), (M.cam ? centre[1] : 0) + dist * Math.sin(pitch), dist * Math.cos(yaw) * Math.cos(pitch)];
    var VP = mul(persp(24 * D, ASPECT, 200, 4000), look(eye, centre));
    function ortho(h, n, f) { var o = new Float32Array(16); o[0] = 1 / h; o[5] = 1 / h; o[10] = -2 / (f - n); o[14] = -(f + n) / (f - n); o[15] = 1; return o; }
    var LDIR = [-0.45, 0.8, 0.65], LL = Math.sqrt(LDIR[0] * LDIR[0] + LDIR[1] * LDIR[1] + LDIR[2] * LDIR[2]);
    var LVP = mul(ortho(700, 100, 3400), look([mid[0] + LDIR[0] / LL * 1700, LDIR[1] / LL * 1700 - 20, LDIR[2] / LL * 1700 - 60], [mid[0], -20, -60]));
    var FLOOR_Y = M.floor || -296.6, floorMesh = new Mesh();
    floorMesh.quad([-700, FLOOR_Y, -900], [1800, FLOOR_Y, -900], [1800, FLOOR_Y, 700], [-700, FLOOR_Y, 700]);
    var floorBuf = buffer(floorMesh), PADS = [[0, 0, -1e4, -1e4], [0, 0, -1e4, -1e4]];   /* base plates standing on the floor: centre x, z, half sizes */
    M.parts.filter(function (p) { return p.k === "x" && p.b[2] < FLOOR_Y + 2; }).slice(0, 2).forEach(function (p, i) { PADS[i] = [(p.b[0] + p.b[1]) / 2, (p.b[4] + p.b[5]) / 2, (p.b[1] - p.b[0]) / 2, (p.b[5] - p.b[4]) / 2]; });
    function project(p) { var x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13], w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return [(x / w * 0.5 + 0.5) * 100, (1 - (y / w * 0.5 + 0.5)) * 100]; }
    /* ---- state ---- */
    var open = {}, target = {}, spin = 0, hotZone = null;
    M.zones.forEach(function (z) { open[z[0]] = 0; target[z[0]] = 0; });
    var labels = M.labels.map(function (L) { var el = doc.createElement("span"); el.className = "gp-name"; el.textContent = L.t; names.appendChild(el); return { L: L, el: el }; });
    function offset(it) {
      var e = it.zone ? open[it.zone] : 0, k = e * e * (3 - 2 * e), o = [it.dx * k, it.quarter * it.e * k, -Math.abs(it.e) * 0.22 * k];
      if (it.out) { o[0] += it.out[0] * it.outLen * k; o[1] += it.out[1] * it.outLen * k; o[2] += it.out[2] * it.outLen * k; }
      return o;
    }
    /* crank drive: the crankshaft is the rotor axis, the cylinder stands on it. Throw K.r, rod length K.L, ph = phase of the throw.
       Parts are modelled at top dead centre. slide: piston, moves along y. rod: swings about the piston pin and follows the crank pin */
    var K = M.kin || {};
    function drive(a, th) {
      var t = th + (a.ph || 0), py = K.r * Math.cos(t), pz = K.r * Math.sin(t), yh = py + Math.sqrt(K.L * K.L - pz * pz), yh0 = K.r + K.L;
      if (a.t === "slide") return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, yh - yh0, 0, 1]);
      var c = (yh - py) / K.L, s = -pz / K.L;
      return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, yh - c * yh0, -s * yh0, 1]);
    }
    var KIND = { casing: 1, carrier: 1, diaph: 1, rotor: 2, sleeve: 2, cut: 3, ceramic: 4 };
    function setMat(m) { gl.uniform3f(prog.uCol, Math.pow(m[0][0], 2.2), Math.pow(m[0][1], 2.2), Math.pow(m[0][2], 2.2)); gl.uniform1f(prog.uMetal, m[1]); gl.uniform1f(prog.uRough, m[2]); }
    function bind(b) { gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); }
    function draw() {
      var c = Math.cos(spin), s = Math.sin(spin), i, it, o;
      for (i = 0; i < items.length; i++) {
        it = items[i];
        if (it.anim) it.m = drive(it.anim, spin);
        else if (it.rot) it.m = new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
        else { o = offset(it); it.m = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, o[0], o[1], o[2], 1]); }
      }
      if (smFbo) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, smFbo); gl.viewport(0, 0, SM, SM); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(depthProg.p); gl.uniformMatrix4fv(depthProg.uLVP, false, LVP);
        for (i = 0; i < items.length; i++) {
          it = items[i]; gl.uniformMatrix4fv(depthProg.uM, false, it.m);
          if (it.buf) { bind(it.buf); gl.drawArrays(gl.TRIANGLES, 0, it.buf.n); }
          if (it.capBuf) { bind(it.capBuf); gl.drawArrays(gl.TRIANGLES, 0, it.capBuf.n); }
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog.p);
      gl.uniformMatrix4fv(prog.uVP, false, VP); gl.uniformMatrix4fv(prog.uLVP, false, LVP); gl.uniform3fv(prog.uEye, eye); gl.uniform1f(prog.uDeco, M.deco === 0 ? 0 : 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, smTex); gl.uniform1i(prog.uSM, 0); gl.uniform1f(prog.uSMon, smFbo ? 1 : 0); gl.uniform1f(prog.uTexel, 1 / SM);
      for (i = 0; i < items.length; i++) {
        it = items[i];
        gl.uniformMatrix4fv(prog.uM, false, it.m);
        gl.uniform1f(prog.uFade, hotZone && it.zone && it.zone !== hotZone ? 0.62 : 0); gl.uniform1f(prog.uCav, it.sup ? 0 : 1);
        if (it.buf) { setMat(MAT[it.mat] || MAT.casing); gl.uniform1f(prog.uKind, KIND[it.mat] || 0); bind(it.buf); gl.drawArrays(gl.TRIANGLES, 0, it.buf.n); }
        if (it.capBuf) { var cm = it.mat === "casing" || it.mat === "carrier" || it.mat === "lining" ? "cut" : it.mat; setMat(MAT[cm] || MAT.cut); gl.uniform1f(prog.uKind, KIND[cm] || 0); bind(it.capBuf); gl.drawArrays(gl.TRIANGLES, 0, it.capBuf.n); }
      }
      if (floorProg) {                          /* the machine's shadow on the floor, blended over the page. Without a shadow map the shade under the body, the contact shadows and the mirror image remain */
        gl.useProgram(floorProg.p); gl.uniformMatrix4fv(floorProg.uVP, false, VP); gl.uniformMatrix4fv(floorProg.uLVP, false, LVP);
        gl.uniform1i(floorProg.uSM, 0); gl.uniform1f(floorProg.uSMon, smFbo ? 1 : 0); gl.uniform1f(floorProg.uTexel, 1 / SM); gl.uniform3fv(floorProg.uC, mid); gl.uniform4fv(floorProg.uB1, PADS[0]); gl.uniform4fv(floorProg.uB2, PADS[1]); gl.uniform1f(floorProg.uH, canvas.height);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        bind(floorBuf); gl.drawArrays(gl.TRIANGLES, 0, floorBuf.n);
        gl.depthMask(true);
        if (reflProg) {                         /* depth first, then colour where the depth matches: one layer, no double blending */
          gl.useProgram(reflProg.p); gl.uniformMatrix4fv(reflProg.uVP, false, VP); gl.uniform1f(reflProg.uFy, FLOOR_Y); gl.uniform1f(reflProg.uH, canvas.height);
          for (var pass = 0; pass < 2; pass++) {
            if (pass) { gl.colorMask(true, true, true, true); gl.depthFunc(gl.EQUAL); } else gl.colorMask(false, false, false, false);
            for (i = 0; i < items.length; i++) if (items[i].sup && items[i].buf) { bind(items[i].buf); gl.drawArrays(gl.TRIANGLES, 0, items[i].buf.n); }
          }
          gl.depthFunc(gl.LESS);
        }
        gl.disable(gl.BLEND);
      }
      var W = stage.clientWidth || 1, H = stage.clientHeight || 1, shown = [];
      labels.forEach(function (lb) {
        var e = open[lb.L.z], k = e * e * (3 - 2 * e), p = project([lb.L.x, lb.L.r + lb.L.e * k, 0]);
        lb.x = p[0] / 100 * W; lb.y = p[1] / 100 * H; lb.el.style.opacity = e > 0.6 ? (e - 0.6) / 0.4 : 0;
        if (e > 0.01) shown.push(lb);
      });
      shown.forEach(function (A) {                                  /* keep tags inside the stage and below the zone numbers */
        A.w = A.w || A.el.offsetWidth; A.h = A.h || A.el.offsetHeight;
        A.x = Math.max(A.w / 2 + 2, Math.min(W - A.w / 2 - 2, A.x)); A.y = Math.max(34 + A.h / 2, A.y);
      });
      shown.sort(function (a, b) { return a.y - b.y; });           /* tags never cover each other: push the lower one down */
      for (i = 0; i < shown.length; i++) {
        var A = shown[i];
        for (var j = 0; j < i; j++) { var B = shown[j]; if (Math.abs(A.x - B.x) < (A.w + B.w) / 2 + 4 && Math.abs(A.y - B.y) < (A.h + B.h) / 2 + 8) A.y = B.y + (A.h + B.h) / 2 + 8; }
      }
      labels.forEach(function (lb) { lb.el.style.left = lb.x + "px"; lb.el.style.top = lb.y + "px"; });
    }
    function size() {
      var w = stage.clientWidth || 800, dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(w / ASPECT * dpr); labels.forEach(function (lb) { lb.w = lb.h = 0; }); draw();
    }
    /* zone links sit above their part of the machine */
    M.zones.forEach(function (z) {
      var el = $(".gp-zone[data-zone='" + z[0] + "']", stage); if (!el) return;
      var a = project([z[1], M.rmax, 0])[0], b = project([z[2], M.rmax, 0])[0]; el.style.left = a + "%"; el.style.width = (b - a) + "%";
    });
    var raf = 0, last = 0, visible = true;
    var paused = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    function moving() { for (var k in open) if (Math.abs(open[k] - target[k]) > 0.001) return true; return false; }
    function frame(now) {
      raf = 0;
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016), k; last = now;
      if (!paused) spin += dt * (M.speed || 0.5);
      for (k in open) { var d = target[k] - open[k]; open[k] = Math.abs(d) < 0.001 ? target[k] : open[k] + d * Math.min(1, dt * 6.5); }
      draw(); run();
    }
    function run() { if (!raf && visible && !doc.hidden && (!paused || moving())) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    function label() { if (btn) { btn.textContent = paused ? "Start rotation" : "Pause rotation"; btn.setAttribute("aria-pressed", paused ? "true" : "false"); } }
    if (btn) { btn.hidden = false; btn.addEventListener("click", function () { paused = !paused; label(); run(); }); }
    label();
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { visible = en[en.length - 1].isIntersecting; run(); }, { rootMargin: "80px" }).observe(stage);
    doc.addEventListener("visibilitychange", run);
    if (window.ResizeObserver) new ResizeObserver(size).observe(stage); else window.addEventListener("resize", size);
    /* a zone opens while its link or its entry in the station list is hovered or focused (class "hot") */
    function sync() { hotZone = null; M.zones.forEach(function (z) { var on = !!$(".gp-zone.hot[data-zone='" + z[0] + "']", stage); target[z[0]] = on ? 1 : 0; if (on) hotZone = z[0]; }); run(); }
    if (window.MutationObserver) $$(".gp-zone", stage).forEach(function (el) { new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ["class"] }); });
    canvas.addEventListener("webglcontextlost", function (ev) { ev.preventDefault(); stage.classList.remove("gl"); stage.classList.add("nogl"); var tg = stage.querySelector(".gp-toggle"); if (tg) tg.hidden = true; });
    stage.classList.add("gl");
    stage.gpSpin = function (v) { spin = v; paused = true; label(); draw(); };
    stage.gpDebug = function () { return { items: items.length, tris: items.reduce(function (a, it) { return a + (it.buf ? it.buf.n : 0) + (it.capBuf ? it.capBuf.n : 0); }, 0) / 3, paused: paused, hot: hotZone, err: gl.getError(), shadows: !!smFbo }; };
    size(); run();
  });
  /* touch: a tap on a zone opens or closes its exploded view; the list beside the model carries the links */
  var tapped = null;
  $$(".gp-zone").forEach(function (el) {
    /* a lift cleared from outside (tap elsewhere, scroll) must not leave the toggle thinking it is still open */
    el.addEventListener("pointerdown", function () { if (tapped === el.getAttribute("data-zone") && !el.classList.contains("hot")) tapped = null; });
    el.addEventListener("click", function (ev) {
      if (!window.matchMedia || !window.matchMedia("(hover: none)").matches) return;
      ev.preventDefault();
      var zone = el.getAttribute("data-zone");
      $$("[data-zone].hot").forEach(function (o) { o.classList.remove("hot"); });
      tapped = tapped === zone ? null : zone;
      if (tapped) $$("[data-zone='" + zone + "']").forEach(function (o) { o.classList.add("hot"); });
    });
  });
})();
