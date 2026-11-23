"""Minimal S-expression reader and writer for KiCad files.

Atoms are kept as Python str; quoted strings are wrapped in Q so the writer
can quote them again. Lists are Python lists.
"""


class Q(str):
    """A quoted string atom."""


def parse(text):
    pos = 0
    n = len(text)
    stack = [[]]
    while pos < n:
        c = text[pos]
        if c in ' \t\r\n':
            pos += 1
        elif c == '(':
            stack.append([])
            pos += 1
        elif c == ')':
            done = stack.pop()
            stack[-1].append(done)
            pos += 1
        elif c == '"':
            pos += 1
            buf = []
            while True:
                ch = text[pos]
                if ch == '\\':
                    nxt = text[pos + 1]
                    buf.append({'n': '\n', 't': '\t', '"': '"', '\\': '\\'}.get(nxt, nxt))
                    pos += 2
                elif ch == '"':
                    pos += 1
                    break
                else:
                    buf.append(ch)
                    pos += 1
            stack[-1].append(Q(''.join(buf)))
        else:
            start = pos
            while pos < n and text[pos] not in ' \t\r\n()':
                pos += 1
            stack[-1].append(text[start:pos])
    return stack[0][0] if len(stack[0]) == 1 else stack[0]


def _quote(s):
    return '"' + s.replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n') + '"'


def fmt_num(v):
    if isinstance(v, bool):
        return 'yes' if v else 'no'
    if isinstance(v, int):
        return str(v)
    s = ('%.4f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def dump(node, indent=0):
    """Serialise a node; short lists stay on one line."""
    if isinstance(node, Q):
        return _quote(node)
    if isinstance(node, str):
        return node
    if isinstance(node, (int, float)):
        return fmt_num(node)
    flat = '(' + ' '.join(dump(x) for x in node) + ')'
    if len(flat) <= 100 and '\n' not in flat:
        return flat
    pad = '\t' * (indent + 1)
    head = []
    rest = []
    for i, x in enumerate(node):
        if isinstance(x, list) and i > 0:
            rest = node[i:]
            break
        head.append(dump(x))
    else:
        return flat
    out = '(' + ' '.join(head)
    for x in rest:
        out += '\n' + pad + dump(x, indent + 1)
    out += '\n' + '\t' * indent + ')'
    return out


def find(node, key):
    for x in node:
        if isinstance(x, list) and x and x[0] == key:
            return x
    return None


def find_all(node, key):
    return [x for x in node if isinstance(x, list) and x and x[0] == key]
