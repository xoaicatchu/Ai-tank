// Shows the game sideways on a phone that is held upright. No web page may lock the screen of an iPhone, so the page itself is turned: the game runs in a frame
// of its own that is as wide as the phone is high. Inside it everything (sizes, media queries, fingers) counts as on a phone held sideways, so the game knows
// nothing of this. When the phone is turned the frame only stands up again and the battle goes on. This script stands in the head, before the game.
(function () {
  try { if (parent !== self && parent.tlHost) return; } catch (e) { /* a foreign page around this one */ }
  var small = Math.min(screen.width, screen.height) < 600 && matchMedia('(pointer: coarse)').matches, flat = false;
  try { flat = !!sessionStorage.getItem('tl-flat'); } catch (e) { return; }
  // a page without an origin of its own cannot reach into its frame
  if (!small || flat || self.origin === 'null') return;
  var frame = document.createElement('iframe'), typing = false, tallest = 0, shrunk = false, host = (self.tlHost = {
    /** the offer of Chrome to install the page: it only comes to the outer one */ offer: null,
    get turned() { return turned; },
    /** true: follow the phone, upright included */
    get free() { try { return localStorage.getItem('tl-view') === 'free'; } catch (e) { return false; } },
    set free(v) { try { localStorage.setItem('tl-view', v ? 'free' : 'side'); } catch (e) { /* kept for this visit only */ } lay(); },
    up: function () { clearTimeout(rescue); },
  }), turned = false, rescue = 0;
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); host.offer = e; });
  var probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  function lay() {
    var w = innerWidth, h = innerHeight, s = getComputedStyle(probe), inset = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft];
    // the keyboard always stands upright on an upright phone, so the page does too while something is typed
    turned = h > w && !host.free && !typing;
    frame.style.cssText = 'position:fixed;left:0;top:0;border:0;background:#0b1426;transform-origin:0 0;width:' + (turned ? h : w) + 'px;height:' + (turned ? w : h) + 'px;' + (turned ? 'transform:translateX(' + w + 'px) rotate(90deg)' : '');
    // turned to the right: the top of the phone is on the left of the picture
    if (turned) inset = [inset[1], inset[2], inset[3], inset[0]];
    var d = frame.contentDocument; if (d && d.documentElement) ['--st', '--sr', '--sb', '--sl'].forEach(function (n, i) { d.documentElement.style.setProperty(n, inset[i]); });
  }
  function field(e) { return !!e && (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/.test(e.type))); }
  function type(on) { if (typing === on) return; typing = on; shrunk = false; tallest = innerHeight; lay(); if (!on) scrollTo(0, 0); }
  function sized() {
    // Android puts the keyboard away and leaves the field active: done typing
    if (typing) { if (innerHeight < tallest - 120) shrunk = true; else if (shrunk && innerHeight >= tallest - 20) { var a = frame.contentDocument.activeElement; if (field(a)) a.blur(); } }
    lay();
  }
  function ready() {
    var d = frame.contentDocument; if (!d) return plain();
    d.addEventListener('focusin', function (e) { if (field(e.target)) type(true); });
    d.addEventListener('focusout', function () { setTimeout(function () { if (!field(d.activeElement)) type(false); }, 150); });
    lay();
  }
  /** The frame does not work here: the page starts again without it. */
  function plain() { try { sessionStorage.setItem('tl-flat', '1'); } catch (e) { return; } location.reload(); }
  document.addEventListener('DOMContentLoaded', function () {
    var page = '<!DOCTYPE html>' + document.documentElement.outerHTML.replace('<head>', '<head><base href="' + document.baseURI.split(/[?#]/)[0].replace(/"/g, '%22') + '">');
    document.body.textContent = ''; document.documentElement.style.cssText = document.body.style.cssText = 'margin:0;height:100%;overflow:hidden;background:#0b1426'; document.body.append(probe, frame);
    frame.allow = 'fullscreen; autoplay; clipboard-write; web-share'; frame.title = document.title; frame.addEventListener('load', ready); lay(); frame.srcdoc = page;
    rescue = setTimeout(plain, 20000); addEventListener('resize', sized); addEventListener('orientationchange', function () { setTimeout(lay, 300); });
    for (var e of ['touchmove', 'gesturestart', 'dblclick']) document.addEventListener(e, function (ev) { ev.preventDefault(); }, { passive: false });
  });
})();
