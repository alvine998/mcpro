module.exports = api => {
  const demo = api.cache.using(() => process.env.MCPRO_DEMO === 'true');
  return {
    presets: ['module:@react-native/babel-preset'],
    plugins: [
      ({ types }) => ({
        visitor: {
          ReferencedIdentifier(path) {
            if (path.node.name === '__MCPRO_DEMO__') {
              path.replaceWith(types.booleanLiteral(demo));
            }
          },
        },
      }),
    ],
  };
};
