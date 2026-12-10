module.exports = api => {
  const baseUrl = api.cache.using(() => process.env.MCPRO_API_BASE_URL || '');
  const demo = api.cache.using(() => process.env.MCPRO_DEMO === 'true');
  return {
    presets: ['module:@react-native/babel-preset'],
    plugins: [
      ({ types }) => ({
        visitor: {
          ReferencedIdentifier(path) {
            if (path.node.name === '__MCPRO_API_BASE_URL__') {
              path.replaceWith(types.stringLiteral(baseUrl));
            }
            if (path.node.name === '__MCPRO_DEMO__') {
              path.replaceWith(types.booleanLiteral(demo));
            }
          },
        },
      }),
    ],
  };
};
