const k=`
import json
import math
import time
import _arche_graphics_bridge

_MAX_COMMANDS = 200_000
_BATCH_SIZE = 200
_BATCH_INTERVAL = 0.016

_queue = []
_total_commands = 0
_last_flush = time.monotonic()
_turtle_counter = 0
_default_turtle = None
_screen_instance = None
_colormode = 1.0
_turtles = []
_custom_shapes = {}
_stamp_counter = 0
_screen_mode = "standard"
_screen_bgcolor = "white"
_screen_delay = 10
_key_release_handlers = {}
_key_press_handlers = {}
_active_timers = set()


class _TooManyStepsError(RuntimeError):
    pass


def _reset_runtime():
    global _queue, _total_commands, _last_flush, _turtle_counter, _default_turtle, _screen_instance, _colormode
    global _turtles, _custom_shapes, _stamp_counter, _screen_mode, _screen_bgcolor, _screen_delay
    _queue = []
    _total_commands = 0
    _last_flush = time.monotonic()
    _turtle_counter = 0
    _default_turtle = None
    _screen_instance = None
    _colormode = 1.0
    _turtles = []
    _custom_shapes = {}
    _stamp_counter = 0
    _screen_mode = "standard"
    _screen_bgcolor = "white"
    _screen_delay = 10
    _key_release_handlers = {}
    _key_press_handlers = {}
    _cancel_all_timers()


def _cancel_all_timers():
    global _active_timers
    try:
        import js
        for tid in list(_active_timers):
            js.clearTimeout(tid)
    except Exception:
        pass
    _active_timers.clear()


def _flush():
    global _queue, _last_flush
    if _queue:
        _arche_graphics_bridge.emit(json.dumps(_queue))
        _queue = []
    _last_flush = time.monotonic()


def _emit(cmd):
    global _total_commands
    _total_commands += 1
    if _total_commands > _MAX_COMMANDS:
        _flush()
        raise _TooManyStepsError("Your drawing has too many steps")
    _queue.append(cmd)
    now = time.monotonic()
    if len(_queue) >= _BATCH_SIZE or (now - _last_flush) >= _BATCH_INTERVAL:
        _flush()


def _parse_color(args):
    if len(args) == 1:
        c = args[0]
        if isinstance(c, str):
            return c
        if isinstance(c, (tuple, list)) and len(c) == 3:
            r, g, b = c
            return _rgb_to_css(r, g, b)
        raise ValueError("Invalid color argument")
    if len(args) == 3:
        return _rgb_to_css(args[0], args[1], args[2])
    raise ValueError("Invalid color argument")


def _rgb_to_css(r, g, b):
    if _colormode == 1.0:
        ri = max(0, min(255, int(round(float(r) * 255.0))))
        gi = max(0, min(255, int(round(float(g) * 255.0))))
        bi = max(0, min(255, int(round(float(b) * 255.0))))
    else:
        ri = max(0, min(255, int(round(float(r)))))
        gi = max(0, min(255, int(round(float(g)))))
        bi = max(0, min(255, int(round(float(b)))))
    return f"rgb({ri}, {gi}, {bi})"


_SUPPORTED_SHAPES = ("classic", "arrow", "turtle", "circle", "square", "triangle", "blank")


def _normalize_shape(name):
    if name in _SUPPORTED_SHAPES:
        return name
    print(f"Note: shape '{name}' is not supported; using 'classic' instead.")
    return "classic"


def _normalize_speed(s):
    if isinstance(s, str):
        mapping = {"fastest": 0, "fast": 10, "normal": 6, "slow": 3, "slowest": 1}
        if s in mapping:
            return mapping[s]
        raise ValueError(f"Invalid speed: {s}")
    val = int(round(float(s)))
    if val < 0:
        return 0
    if val > 10:
        return 10
    return val


def _unsupported(name):
    def _raiser(*args, **kwargs):
        raise NotImplementedError(f"{name} is not supported yet")
    return _raiser


class Turtle:
    def __init__(self, shape="arrow", visible=True):
        global _turtle_counter
        _turtle_counter += 1
        self._id = f"t{_turtle_counter}"
        self._x = 0.0
        self._y = 0.0
        self._heading = 0.0
        self._pen_down = True
        self._pen_color = "black"
        self._fill_color = "black"
        self._pen_size = 1.0
        self._speed = 3
        self._visible = bool(visible)
        self._shape = _normalize_shape(shape)
        self._filling = False
        self._fill_poly = []
        self._emit_state()

    def _emit_state(self):
        _emit({
            "kind": "turtle_state",
            "turtleId": self._id,
            "x": self._x,
            "y": self._y,
            "heading": self._heading,
            "visible": self._visible,
            "shape": self._shape,
            "penColor": self._pen_color,
            "fillColor": self._fill_color,
            "speed": self._speed,
        })

    def _move_to(self, nx, ny):
        ox, oy = self._x, self._y
        self._x = float(nx)
        self._y = float(ny)
        if self._filling:
            self._fill_poly.append([self._x, self._y])
        if self._pen_down:
            _emit({
                "kind": "line",
                "turtleId": self._id,
                "x1": ox,
                "y1": oy,
                "x2": self._x,
                "y2": self._y,
                "heading": self._heading,
                "color": self._pen_color,
                "width": self._pen_size,
                "visible": self._visible,
                "shape": self._shape,
                "fillColor": self._fill_color,
                "speed": self._speed,
            })
        else:
            _emit({
                "kind": "move",
                "turtleId": self._id,
                "x": self._x,
                "y": self._y,
                "heading": self._heading,
                "visible": self._visible,
                "shape": self._shape,
                "penColor": self._pen_color,
                "fillColor": self._fill_color,
                "speed": self._speed,
            })

    def forward(self, distance):
        rad = math.radians(self._heading)
        nx = self._x + float(distance) * math.cos(rad)
        ny = self._y + float(distance) * math.sin(rad)
        self._move_to(nx, ny)

    fd = forward

    def backward(self, distance):
        self.forward(-float(distance))

    bk = backward
    back = backward

    def left(self, angle):
        self._heading = (self._heading + float(angle)) % 360.0
        self._emit_state()

    lt = left

    def right(self, angle):
        self._heading = (self._heading - float(angle)) % 360.0
        self._emit_state()

    rt = right

    def goto(self, x, y=None):
        if y is None:
            nx, ny = x[0], x[1]
        else:
            nx, ny = x, y
        self._move_to(nx, ny)

    setpos = goto
    setposition = goto

    def setx(self, x):
        self._move_to(float(x), self._y)

    def sety(self, y):
        self._move_to(self._x, float(y))

    def setheading(self, to_angle):
        self._heading = float(to_angle) % 360.0
        self._emit_state()

    seth = setheading

    def home(self):
        self._move_to(0.0, 0.0)
        self._heading = 0.0
        self._emit_state()

    def circle(self, radius, extent=None, steps=None):
        r = float(radius)
        ext = 360.0 if extent is None else float(extent)
        if steps is None:
            frac = abs(ext) / 360.0
            steps = 1 + int(min(11.0 + abs(r) / 6.0, 59.0) * frac)
            steps = max(12, steps)
        else:
            steps = max(1, int(steps))

        w = ext / steps
        w2 = 0.5 * w
        l = 2.0 * r * math.sin(math.radians(w2))
        if r < 0:
            l, w, w2 = -l, -w, -w2
            if extent is not None and ext < 0:
                pass
        # Standard turtle arc stepping: half turn, move chord, full turns, half turn
        self._heading = (self._heading + w2) % 360.0
        for i in range(steps):
            rad = math.radians(self._heading)
            nx = self._x + l * math.cos(rad)
            ny = self._y + l * math.sin(rad)
            if i < steps - 1:
                self._heading = (self._heading + w) % 360.0
            else:
                self._heading = (self._heading + w2) % 360.0
            self._move_to(nx, ny)
        self._emit_state()

    def dot(self, size=None, *color_args):
        if size is None:
            dot_size = max(self._pen_size + 4.0, 2.0 * self._pen_size)
        else:
            dot_size = float(size)
        dot_color = _parse_color(color_args) if color_args else self._pen_color
        _emit({
            "kind": "dot",
            "turtleId": self._id,
            "x": self._x,
            "y": self._y,
            "size": dot_size,
            "color": dot_color,
            "speed": self._speed,
        })

    def penup(self):
        self._pen_down = False

    pu = penup
    up = penup

    def pendown(self):
        self._pen_down = True

    pd = pendown
    down = pendown

    def isdown(self):
        return self._pen_down

    def pensize(self, width=None):
        if width is None:
            return self._pen_size
        self._pen_size = float(width)

    width = pensize

    def pencolor(self, *args):
        if not args:
            return self._pen_color
        self._pen_color = _parse_color(args)
        self._emit_state()

    def fillcolor(self, *args):
        if not args:
            return self._fill_color
        self._fill_color = _parse_color(args)
        self._emit_state()

    def color(self, *args):
        if not args:
            return (self._pen_color, self._fill_color)
        if len(args) == 2 and not isinstance(args[0], (int, float)):
            self._pen_color = _parse_color((args[0],))
            self._fill_color = _parse_color((args[1],))
        else:
            c = _parse_color(args)
            self._pen_color = c
            self._fill_color = c
        self._emit_state()

    def begin_fill(self):
        self._filling = True
        self._fill_poly = [[self._x, self._y]]

    def end_fill(self):
        if self._filling and len(self._fill_poly) >= 3:
            _emit({
                "kind": "fill_polygon",
                "points": self._fill_poly,
                "color": self._fill_color,
            })
        self._filling = False
        self._fill_poly = []

    def speed(self, speed=None):
        if speed is None:
            return self._speed
        self._speed = _normalize_speed(speed)
        self._emit_state()

    def hideturtle(self):
        self._visible = False
        self._emit_state()

    ht = hideturtle

    def showturtle(self):
        self._visible = True
        self._emit_state()

    st = showturtle

    def isvisible(self):
        return self._visible

    def shape(self, name=None):
        if name is None:
            return self._shape
        self._shape = _normalize_shape(name)
        self._emit_state()

    def clear(self):
        _emit({"kind": "clear_turtle", "turtleId": self._id})

    def reset(self):
        _cancel_all_timers()
        self.clear()
        self._x = 0.0
        self._y = 0.0
        self._heading = 0.0
        self._pen_down = True
        self._pen_color = "black"
        self._fill_color = "black"
        self._pen_size = 1.0
        self._speed = 3
        self._visible = True
        self._shape = "arrow"
        self._filling = False
        self._fill_poly = []
        self._emit_state()

    def write(self, arg, move=False, align="left", font=("Arial", 12, "normal")):
        text = str(arg)
        font_family = "Arial"
        font_size = 12
        font_style = "normal"
        if isinstance(font, (tuple, list)):
            if len(font) >= 1:
                font_family = str(font[0])
            if len(font) >= 2:
                font_size = int(font[1])
            if len(font) >= 3:
                font_style = str(font[2])
        css_weight = "bold" if "bold" in font_style else "normal"
        css_italic = "italic" if "italic" in font_style else "normal"
        css_font = f"{css_italic} {css_weight} {font_size}px {font_family}"
        norm_align = align if align in ("left", "center", "right") else "left"
        _emit({
            "kind": "write",
            "turtleId": self._id,
            "x": self._x,
            "y": self._y,
            "text": text,
            "font": css_font,
            "align": norm_align,
            "color": self._pen_color,
            "speed": self._speed,
        })

    def stamp(self):
        _emit({
            "kind": "stamp",
            "turtleId": self._id,
            "x": self._x,
            "y": self._y,
            "heading": self._heading,
            "shape": self._shape,
            "penColor": self._pen_color,
            "fillColor": self._fill_color,
            "speed": self._speed,
        })

    def position(self):
        return (self._x, self._y)

    pos = position

    def xcor(self):
        return self._x

    def ycor(self):
        return self._y

    def heading(self):
        return self._heading

    def distance(self, x, y=None):
        if isinstance(x, Turtle):
            tx, ty = x._x, x._y
        elif y is None:
            tx, ty = float(x[0]), float(x[1])
        else:
            tx, ty = float(x), float(y)
        return math.hypot(tx - self._x, ty - self._y)

    def towards(self, x, y=None):
        if isinstance(x, Turtle):
            tx, ty = x._x, x._y
        elif y is None:
            tx, ty = float(x[0]), float(x[1])
        else:
            tx, ty = float(x), float(y)
        return math.degrees(math.atan2(ty - self._y, tx - self._x)) % 360.0

    onclick = _unsupported("onclick")
    onrelease = _unsupported("onrelease")
    ondrag = _unsupported("ondrag")

    def degrees(self, fullcircle=360.0):
        self._degrees_per_circle = float(fullcircle)

    def radians(self):
        self._degrees_per_circle = 2.0 * math.pi

    def filling(self):
        return bool(self._filling)

    def pen(self, pen=None, **pendict):
        if pen is None and not pendict:
            return {
                "shown": self._visible,
                "pendown": self._pen_down,
                "pencolor": self._pen_color,
                "fillcolor": self._fill_color,
                "pensize": self._pen_size,
                "speed": self._speed,
                "resizemode": "noresize",
                "stretchfactor": (self._shapesize[0], self._shapesize[1]),
                "outline": self._shapesize[2],
                "tilt": self._tilt,
                "shearfactor": self._shearfactor,
            }
        attrs = dict(pen) if isinstance(pen, dict) else {}
        attrs.update(pendict)
        if "shown" in attrs:
            self._visible = bool(attrs["shown"])
        if "pendown" in attrs:
            self._pen_down = bool(attrs["pendown"])
        if "pencolor" in attrs:
            self.pencolor(attrs["pencolor"])
        if "fillcolor" in attrs:
            self.fillcolor(attrs["fillcolor"])
        if "pensize" in attrs:
            self.pensize(attrs["pensize"])
        if "speed" in attrs:
            self.speed(attrs["speed"])
        self._emit_state()

    def shapesize(self, stretch_wid=None, stretch_len=None, outline=None):
        if stretch_wid is None and stretch_len is None and outline is None:
            return self._shapesize
        wid = float(stretch_wid) if stretch_wid is not None else self._shapesize[0]
        length = float(stretch_len) if stretch_len is not None else wid
        out = float(outline) if outline is not None else self._shapesize[2]
        self._shapesize = (wid, length, out)
        return self._shapesize

    turtlesize = shapesize

    def shearfactor(self, shear=None):
        if shear is None:
            return self._shearfactor
        self._shearfactor = float(shear)

    def tilt(self, angle):
        self._tilt = (self._tilt + float(angle)) % 360.0

    def tiltangle(self, angle=None):
        if angle is None:
            return self._tilt
        self._tilt = float(angle) % 360.0

    settiltangle = tiltangle

    def begin_poly(self):
        self._recording_poly = True
        self._poly = [(self._x, self._y)]

    def end_poly(self):
        self._recording_poly = False

    def get_poly(self):
        return tuple(self._poly)

    def clone(self):
        c = Turtle(shape=self._shape, visible=self._visible)
        c._x = self._x
        c._y = self._y
        c._heading = self._heading
        c._pen_down = self._pen_down
        c._pen_color = self._pen_color
        c._fill_color = self._fill_color
        c._pen_size = self._pen_size
        c._speed = self._speed
        c._emit_state()
        return c

    def getturtle(self):
        return self

    getpen = getturtle

    def undo(self):
        pass

    def clearstamp(self, stampid):
        pass

    def clearstamps(self, n=None):
        pass

    def __getattr__(self, name):
        return _unsupported(f"Turtle.{name}")


class _Screen:
    def bgcolor(self, *args):
        if not args:
            return "white"
        _emit({"kind": "bgcolor", "color": _parse_color(args)})

    def title(self, titlestring):
        _emit({"kind": "title", "text": str(titlestring)})

    def tracer(self, n=None, delay=None):
        pass

    def update(self):
        _flush()

    def setup(self, width=None, height=None, startx=None, starty=None):
        pass

    def exitonclick(self):
        _emit({"kind": "done"})
        _flush()

    def colormode(self, cmode=None):
        global _colormode
        if cmode is None:
            return _colormode
        if cmode in (1, 1.0):
            _colormode = 1.0
        elif cmode in (255, 255.0):
            _colormode = 255.0
        else:
            raise ValueError("colormode must be 1 or 255")

    def clear(self):
        _emit({"kind": "clear_all"})

    def reset(self):
        _cancel_all_timers()
        self.clear()

    onclick = _unsupported("Screen.onclick")
    onscreenclick = _unsupported("Screen.onscreenclick")
    textinput = _unsupported("Screen.textinput")
    numinput = _unsupported("Screen.numinput")

    def ontimer(self, fun, t=0):
        try:
            import js
            from pyodide.ffi import create_proxy
        except Exception:
            return
        tid_box = [None]
        def _callback():
            _active_timers.discard(tid_box[0])
            try:
                fun()
            finally:
                _flush()
                proxy.destroy()
        proxy = create_proxy(_callback)
        tid = js.setTimeout(proxy, max(0, int(t)))
        tid_box[0] = tid
        _active_timers.add(tid)

    def listen(self, xdummy=None, ydummy=None):
        _emit({"kind": "listen"})
        _flush()

    def onkey(self, fun, key):
        if fun is None:
            _key_release_handlers.pop(str(key), None)
        else:
            _key_release_handlers[str(key)] = fun

    onkeyrelease = onkey

    def onkeypress(self, fun, key=None):
        if key is None:
            return
        if fun is None:
            _key_press_handlers.pop(str(key), None)
        else:
            _key_press_handlers[str(key)] = fun
    bgpic = _unsupported("Screen.bgpic")

    def screensize(self, canvwidth=None, canvheight=None, bg=None):
        if bg is not None:
            self.bgcolor(bg)
        if canvwidth is None and canvheight is None:
            return (400, 300)
        return (canvwidth or 400, canvheight or 300)

    def delay(self, delay=None):
        global _screen_delay
        if delay is None:
            return _screen_delay
        _screen_delay = int(delay)

    def window_width(self):
        return 600

    def window_height(self):
        return 500

    def setworldcoordinates(self, llx, lly, urx, ury):
        pass

    def clearscreen(self):
        self.clear()

    def resetscreen(self):
        self.reset()

    def mode(self, mode=None):
        global _screen_mode
        if mode is None:
            return _screen_mode
        if mode in ("standard", "logo", "world"):
            _screen_mode = mode
        else:
            print(f"Note: mode '{mode}' is not supported; using 'standard' instead.")
            _screen_mode = "standard"

    def bye(self):
        _cancel_all_timers()
        self.exitonclick()

    def turtles(self):
        return list(_turtles)

    def register_shape(self, name, shape=None):
        _custom_shapes[name] = shape

    addshape = register_shape

    def getshapes(self):
        return list(_SUPPORTED_SHAPES) + [k for k in _custom_shapes if k not in _SUPPORTED_SHAPES]

    def getcanvas(self):
        return _unsupported("Screen.getcanvas")()

    def done(self):
        _emit({"kind": "done"})
        _flush()

    mainloop = done

    def __getattr__(self, name):
        return _unsupported(f"Screen.{name}")


def Screen():
    global _screen_instance
    if _screen_instance is None:
        _screen_instance = _Screen()
    return _screen_instance


def _get_default_turtle():
    global _default_turtle
    if _default_turtle is None:
        _default_turtle = Turtle()
    return _default_turtle


def done():
    _emit({"kind": "done"})
    _flush()


mainloop = done


def exitonclick():
    Screen().exitonclick()


def colormode(cmode=None):
    return Screen().colormode(cmode)


def bgcolor(*args):
    return Screen().bgcolor(*args)


def title(titlestring):
    return Screen().title(titlestring)


def tracer(n=None, delay=None):
    return Screen().tracer(n, delay)


def update():
    return Screen().update()


def setup(width=None, height=None, startx=None, starty=None):
    return Screen().setup(width, height, startx, starty)


RawTurtle = Turtle
RawPen = Turtle
Pen = Turtle


class Vec2D(tuple):
    def __new__(cls, x, y):
        return super().__new__(cls, (float(x), float(y)))

    def __add__(self, other):
        return Vec2D(self[0] + other[0], self[1] + other[1])

    def __sub__(self, other):
        return Vec2D(self[0] - other[0], self[1] - other[1])

    def __mul__(self, other):
        if isinstance(other, Vec2D):
            return self[0] * other[0] + self[1] * other[1]
        return Vec2D(self[0] * other, self[1] * other)

    def __abs__(self):
        return math.hypot(self[0], self[1])


def turtles():
    return Screen().turtles()


def screensize(canvwidth=None, canvheight=None, bg=None):
    return Screen().screensize(canvwidth, canvheight, bg)


def delay(d=None):
    return Screen().delay(d)


def window_width():
    return Screen().window_width()


def window_height():
    return Screen().window_height()


def setworldcoordinates(llx, lly, urx, ury):
    return Screen().setworldcoordinates(llx, lly, urx, ury)


def clearscreen():
    return Screen().clearscreen()


def resetscreen():
    return Screen().resetscreen()


def mode(m=None):
    return Screen().mode(m)


def bye():
    return Screen().bye()


def register_shape(name, shape=None):
    return Screen().register_shape(name, shape)


addshape = register_shape


for _fn_name in (
    "forward", "fd", "backward", "bk", "back",
    "left", "lt", "right", "rt",
    "goto", "setpos", "setposition", "setx", "sety",
    "setheading", "seth", "home",
    "circle", "dot", "undo",
    "penup", "pu", "up", "pendown", "pd", "down", "isdown",
    "pensize", "width", "pencolor", "fillcolor", "color", "pen",
    "begin_fill", "end_fill", "filling",
    "speed", "hideturtle", "ht", "showturtle", "st", "isvisible", "shape",
    "shapesize", "turtlesize", "shearfactor", "tilt", "tiltangle", "settiltangle",
    "begin_poly", "end_poly", "get_poly", "clone", "getturtle", "getpen",
    "clear", "reset", "write", "stamp", "clearstamp", "clearstamps",
    "position", "pos", "xcor", "ycor", "heading", "distance", "towards",
    "degrees", "radians",
):
    def _make_wrapper(name):
        def _wrapper(*args, **kwargs):
            return getattr(_get_default_turtle(), name)(*args, **kwargs)
        _wrapper.__name__ = name
        return _wrapper
    globals()[_fn_name] = _make_wrapper(_fn_name)

for _screen_fn_name in (
    "listen", "onkey", "onkeypress", "onkeyrelease",
    "onclick", "onscreenclick", "ontimer",
    "bgpic", "textinput", "numinput",
    "clear", "reset", "getshapes", "getcanvas",
):
    def _make_screen_wrapper(name):
        def _wrapper(*args, **kwargs):
            return getattr(Screen(), name)(*args, **kwargs)
        _wrapper.__name__ = name
        return _wrapper
    globals()[_screen_fn_name] = _make_screen_wrapper(_screen_fn_name)


def __getattr__(name):
    return _unsupported(name)
`,T="314.0.8",N=`https://cdn.jsdelivr.net/pyodide/v${T}/full/`,S=`${N}pyodide.mjs`,v=0,E=1,z=2,x=0,P=2;let c=null,h=null,g=null,o=null,y=null,p=null,u=null,d=null,m=0,w=null;function r(e){self.postMessage(e)}function A(e){const t=e.split(/\r?\n/).map(_=>_.trimEnd()).filter(_=>_.length>0),s=t[t.length-1]??"PythonError";let i=null;const a=/File "<(?:exec|user)>", line (\d+)/g;let f;for(;(f=a.exec(e))!==null;)i=f[1];return i?`Line ${i}: ${s}
`:`${s}
`}function D(e){if(!u)return[P,0];try{o==null||o()}catch{}Atomics.store(u,0,x);const t=JSON.parse(e);for(r({type:"STEP_PAUSED",runId:m,snapshot:t});;){const s=Atomics.load(u,0);if(s!==x){const i=Atomics.load(u,1);return[s,i]}Atomics.wait(u,0,x)}}function I(e){if(d&&d[0]===2)return!0;if(e&&typeof e=="object"){const t=e;if(t.type==="KeyboardInterrupt"||typeof t.message=="string"&&/KeyboardInterrupt\s*$/.test(t.message.trim()))return!0}return!1}function U(e){if(!y||!p)return"";try{o==null||o()}catch{}for(Atomics.store(p,0,v),r({type:"INPUT_REQUEST",runId:m,promptText:e});;){const t=Atomics.load(p,0);if(t===z)return null;if(t===E){const s=Atomics.load(p,1),i=new Uint8Array(y,8,s).slice();return new TextDecoder().decode(i)}Atomics.wait(p,0,v)}}async function O(e){r({type:"LOADING"});try{const s=await(await import(S)).loadPyodide({indexURL:N});d&&s.setInterruptBuffer(d),s.registerJsModule("_arche_graphics_bridge",{emit(i){try{const a=JSON.parse(i);Array.isArray(a)&&a.length>0&&r({type:"GRAPHICS",runId:m,commands:a})}catch{}}}),s.runPython(`
import sys, types
_arche_turtle_mod = types.ModuleType("turtle")
exec(${JSON.stringify(k)}, _arche_turtle_mod.__dict__)
sys.modules["turtle"] = _arche_turtle_mod
`),g=s.runPython('import sys; sys.modules["turtle"]._reset_runtime'),o=s.runPython('import sys; sys.modules["turtle"]._flush'),h=s.runPython(`
import builtins as _arche_builtins

def _arche_bind_input(js_fn, ns):
    def _arche_input(prompt=""):
        result = js_fn("" if prompt is None else str(prompt))
        if result is None:
            raise KeyboardInterrupt()
        return result
    ns["input"] = _arche_input
    _arche_builtins.input = _arche_input

_arche_bind_input
`),s.registerJsModule("_arche_debug_bridge",{waitForAction:D}),w=s.runPython(`
import inspect
import json
import sys
import types
import _arche_debug_bridge

def _arche_truncate(text, limit=80):
    if len(text) <= limit:
        return text
    return text[:limit - 1] + "…"

def _arche_format_value(val):
    if inspect.isfunction(val) and getattr(val, "__module__", None) == "__main__":
        return f"<function {val.__name__}>", "function"
    if isinstance(val, list):
        items = [_arche_truncate(repr(x), 40) for x in val[:10]]
        suffix = f", … {len(val) - 10} more" if len(val) > 10 else ""
        return _arche_truncate("[" + ", ".join(items) + suffix + "]"), "list"
    if isinstance(val, tuple):
        items = [_arche_truncate(repr(x), 40) for x in val[:10]]
        suffix = f", … {len(val) - 10} more" if len(val) > 10 else ""
        comma = "," if len(val) == 1 else ""
        return _arche_truncate("(" + ", ".join(items) + comma + suffix + ")"), "tuple"
    if isinstance(val, set):
        seq = list(val)
        items = [_arche_truncate(repr(x), 40) for x in seq[:10]]
        suffix = f", … {len(seq) - 10} more" if len(seq) > 10 else ""
        return _arche_truncate("{" + ", ".join(items) + suffix + "}") if seq else "set()", "set"
    if isinstance(val, dict):
        pairs = list(val.items())
        items = [f"{_arche_truncate(repr(k), 25)}: {_arche_truncate(repr(v), 30)}" for k, v in pairs[:10]]
        suffix = f", … {len(pairs) - 10} more" if len(pairs) > 10 else ""
        return _arche_truncate("{" + ", ".join(items) + suffix + "}"), "dict"
    return _arche_truncate(repr(val)), type(val).__name__

def _arche_should_hide(name, val):
    if name.startswith("_") or "_arche" in name:
        return True
    if isinstance(val, types.ModuleType):
        return True
    if inspect.isbuiltin(val) or inspect.ismethoddescriptor(val):
        return True
    if inspect.isfunction(val) or inspect.isclass(val):
        mod = getattr(val, "__module__", None)
        fn_name = getattr(val, "__name__", "")
        if mod != "__main__" or "_arche" in fn_name:
            return True
    val_mod = getattr(type(val), "__module__", None)
    if val_mod not in (None, "builtins", "__main__"):
        return True
    if "_arche" in repr(val):
        return True
    return False

def _arche_run_step(code_str, ns):
    compiled = compile(code_str, "<user>", "exec")
    prev_frames = {}
    is_first = True
    target_line = 0

    def _trace(frame, event, arg):
        nonlocal prev_frames, is_first, target_line
        if frame.f_code.co_filename != "<user>":
            return None
        if event != "line":
            return _trace

        lineno = frame.f_lineno
        if target_line > 0 and lineno != target_line:
            return _trace
        target_line = 0

        frames = []
        f = frame
        while f is not None:
            if f.f_code.co_filename == "<user>":
                frames.append(f)
            f = f.f_back

        call_stack = []
        new_prev_frames = {}
        for idx, fr in enumerate(frames):
            fname = "Global" if fr.f_code.co_name == "<module>" else fr.f_code.co_name
            frame_key = (idx, fname)
            prev_vars = prev_frames.get(frame_key, {})
            curr_vars = {}
            out_vars = []

            for k, v in fr.f_locals.items():
                if _arche_should_hide(k, v):
                    continue
                val_str, type_str = _arche_format_value(v)
                curr_vars[k] = (val_str, type_str)
                changed = (k not in prev_vars) or (prev_vars[k] != (val_str, type_str))
                if is_first or changed:
                    out_vars.append({
                        "name": k,
                        "value": val_str,
                        "type": type_str,
                        "changed": (not is_first) and changed,
                    })

            new_prev_frames[frame_key] = curr_vars
            call_stack.append({
                "functionName": fname,
                "variables": out_vars,
            })

        prev_frames = new_prev_frames
        payload = {
            "line": lineno,
            "callStack": call_stack,
            "isDelta": not is_first,
        }
        is_first = False

        res = _arche_debug_bridge.waitForAction(json.dumps(payload))
        action = int(res[0])
        t_line = int(res[1])

        if action == 3:
            raise KeyboardInterrupt()
        if action == 2:
            sys.settrace(None)
            return None
        if action == 4 and t_line > 0:
            target_line = t_line
        return _trace

    sys.settrace(_trace)
    try:
        exec(compiled, ns, ns)
    finally:
        sys.settrace(None)

_arche_run_step
`),c=s,r({type:"READY",languageId:e})}catch(t){r({type:"LOAD_ERROR",message:t instanceof Error?t.message:"Failed to load Python runtime"})}}function R(e,t,s=!1){var b;if(!c){r({type:"ERROR",runId:e,message:`Python runtime is not ready yet.
`});return}m=e,d&&(d[0]=0);const i=new TextDecoder,a=new TextDecoder;c.setStdout({isatty:!1,write(l){const n=i.decode(l,{stream:!0});return n.length>0&&r({type:"OUTPUT",runId:e,text:n,stream:"stdout"}),l.length}}),c.setStderr({isatty:!1,write(l){const n=a.decode(l,{stream:!0});return n.length>0&&r({type:"OUTPUT",runId:e,text:n,stream:"stderr"}),l.length}});const f=c.globals.get("dict"),_=f();try{g==null||g(),_.set("__name__","__main__"),h==null||h(U,_),s&&w?w(t,_):c.runPython(t,{globals:_}),o==null||o();const l=i.decode();l&&r({type:"OUTPUT",runId:e,text:l,stream:"stdout"});const n=a.decode();n&&r({type:"OUTPUT",runId:e,text:n,stream:"stderr"}),r({type:"COMPLETED",runId:e})}catch(l){try{if(I(l))r({type:"STOPPED",runId:e});else{const n=l instanceof Error?l.message:String(l);r({type:"OUTPUT",runId:e,text:A(n),stream:"stderr"}),r({type:"COMPLETED",runId:e})}}catch(n){r({type:"OUTPUT",runId:e,text:`${n instanceof Error?n.message:"Runtime error"}
`,stream:"stderr"}),r({type:"COMPLETED",runId:e})}}finally{try{_.destroy()}catch{}try{(b=f.destroy)==null||b.call(f)}catch{}}}self.onmessage=e=>{const t=e.data;try{if(t.type==="INIT"){y=t.sharedInputBuffer,p=new Int32Array(y),u=t.sharedDebugBuffer?new Int32Array(t.sharedDebugBuffer):null,d=new Uint8Array(t.interruptBuffer),O(t.languageId);return}t.type==="RUN"&&R(t.runId,t.code,!!t.stepMode)}catch(s){r({type:"ERROR",runId:m,message:`${s instanceof Error?s.message:"Runner error"}
`})}};
