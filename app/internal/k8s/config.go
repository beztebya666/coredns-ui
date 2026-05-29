package k8s

import (
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

// ConfigCM holds runtime UI configuration (e.g. the Prometheus URL) so it
// survives pod restarts.
const ConfigCM = "coredns-ui-config"

// GetUIConfig returns the UI config map (empty if it doesn't exist yet).
func (c *Client) GetUIConfig() map[string]string {
	cx, cancel := ctx()
	defer cancel()
	cm, err := c.cs.CoreV1().ConfigMaps(c.uiNS).Get(cx, ConfigCM, metav1.GetOptions{})
	if err != nil || cm.Data == nil {
		return map[string]string{}
	}
	return cm.Data
}

// SetUIConfig upserts a single key in the UI config map.
func (c *Client) SetUIConfig(key, val string) error {
	cx, cancel := ctx()
	defer cancel()
	api := c.cs.CoreV1().ConfigMaps(c.uiNS)
	cm, err := api.Get(cx, ConfigCM, metav1.GetOptions{})
	if err != nil {
		cm = &corev1.ConfigMap{
			ObjectMeta: metav1.ObjectMeta{Name: ConfigCM, Namespace: c.uiNS},
			Data:       map[string]string{key: val},
		}
		_, err = api.Create(cx, cm, metav1.CreateOptions{})
		return err
	}
	if cm.Data == nil {
		cm.Data = map[string]string{}
	}
	cm.Data[key] = val
	_, err = api.Update(cx, cm, metav1.UpdateOptions{})
	return err
}
