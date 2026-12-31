const { requireResNroEnabled, requireResNroLoginApi } = require('../../middleware/res-nro.middleware');
const resNroHelper = require('../../helper/res-nro');

module.exports = {
  name: 'api/res-nro/cart/add',
  method: 'POST',
  middleware: [requireResNroEnabled, requireResNroLoginApi],
  run: async ({ req, res, sql }) => {
    const result = await resNroHelper.addToCart(sql, req.auth.id, req.body?.resId);
    if (!result.ok) {
      return res.status(result.status || 400).json({
        success: false,
        error: true,
        message: result.message
      });
    }
    return res.json({
      success: true,
      alreadyInCart: result.alreadyInCart,
      cartCount: result.cartCount,
      message: result.message
    });
  }
};
