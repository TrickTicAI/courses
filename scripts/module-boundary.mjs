import path from 'node:path';
export const boundary = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { private: 'Import other modules through their public index.ts.' },
  },
  create(context) {
    const source = context.filename;
    const owner = path.relative(process.cwd(), source).split(path.sep);
    if (owner[0] !== 'modules') return {};
    function check(node) {
      const spec = node.source?.value ?? node.arguments?.[0]?.value;
      if (typeof spec !== 'string') return;
      const target = spec.startsWith('@/')
        ? path.resolve(spec.slice(2))
        : path.resolve(path.dirname(source), spec);
      const [base, id, ...rest] = path.relative(process.cwd(), target).split(path.sep);
      if (
        base === 'modules' &&
        id !== owner[1] &&
        rest.length &&
        !/^index(?:\.[cm]?[jt]sx?)?$/.test(rest.join('/'))
      )
        context.report({ node, messageId: 'private' });
    }
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
      'CallExpression[callee.name="require"]': check,
    };
  },
};
