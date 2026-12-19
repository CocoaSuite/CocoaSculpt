export default {
  optimizeDeps: { include: ["meshoptimizer"] },
  server: {
    watch: {
      ignored: ["**/screenshots/**", "**/CocoaSculpt.html", "**/desktop/**"],
    },
  },
};
