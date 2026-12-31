const { requireResNroEnabled, requireResNroLoginApi } = require('../../middleware/res-nro.middleware');
const resNroHelper = require('../../helper/res-nro');

module.exports = {
  name: 'api/res-nro/cart/remove',
  method: 'POST',
  middleware: [requireResNroEnabled, requireResNroLoginApi],
  run: async ({ req, res, sql }) => {
    const result = await resNroHelper.removeFromCart(sql, req.auth.id, {
      resId: req.body?.resId,
      clearAll: Boolean(req.body?.clearAll)
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({
        success: false,
        error: true,
        message: result.message
      });
    }
    return res.json({
      success: true,
      cartCount: result.cartCount,
      totalPrice: result.totalPrice,
      message: result.message
    });
  }
};
