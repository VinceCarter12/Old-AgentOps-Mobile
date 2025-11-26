module.exports = function(api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Tamagui babel plugin temporarily disabled due to config loading issues
      // The app will work fine without it, just without compile-time optimizations
    ]
  };
};
