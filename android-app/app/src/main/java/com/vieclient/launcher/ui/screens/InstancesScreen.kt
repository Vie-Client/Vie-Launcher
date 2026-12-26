package com.vieclient.launcher.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vieclient.launcher.ui.theme.VieColors
import com.vieclient.launcher.viewmodel.VieUiState

@Composable
fun InstancesScreen(
    state: VieUiState,
    onSelect: (String) -> Unit,
    onCreate: (name: String, mcVersion: String, loader: String, ramMb: Int) -> Unit,
) {
    val isVi = state.language == "vi"
    var showCreate by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = if (isVi) "Hồ sơ game" else "Instances",
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
                color = VieColors.InkPrimary,
            )
            Button(
                onClick = { showCreate = true },
                colors = ButtonDefaults.buttonColors(containerColor = VieColors.Crimson),
                shape = RoundedCornerShape(10.dp),
            ) {
                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (isVi) "Tạo hồ sơ" else "New", fontWeight = FontWeight.SemiBold)
            }
        }

        state.instances.forEach { inst ->
            val selected = inst.id == state.selectedInstanceId
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = if (selected) VieColors.BgSurfaceHover else VieColors.BgSurface,
                border = BorderStroke(1.dp, if (selected) VieColors.Bronze else VieColors.BorderSubtle),
                modifier = Modifier.fillMaxWidth().clickable { onSelect(inst.id) },
            ) {
                Row(
                    modifier = Modifier.padding(14.dp).fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column {
                        Text(inst.name, fontSize = 15.sp, fontWeight = FontWeight.Bold, color = VieColors.InkPrimary)
                        Spacer(Modifier.height(2.dp))
                        Text(
                            "${inst.mcVersion} · ${inst.loader} · ${inst.ramMb / 1024} GB RAM · ${inst.renderer.label}",
                            fontSize = 11.5.sp,
                            color = VieColors.InkSecondary,
                        )
                    }
                    if (selected) {
                        Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = VieColors.Jade)
                    }
                }
            }
        }
    }

    if (showCreate) {
        var name by remember { mutableStateOf("Vie PvP 1.21.11") }
        var loader by remember { mutableStateOf("Fabric") }
        var ramGb by remember { mutableFloatStateOf(3f) }
        AlertDialog(
            onDismissRequest = { showCreate = false },
            containerColor = VieColors.BgSurface,
            title = { Text(if (isVi) "Tạo hồ sơ mới" else "Create Instance", color = VieColors.InkPrimary) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        label = { Text(if (isVi) "Tên hồ sơ" else "Profile name") },
                        singleLine = true,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("Fabric", "Vanilla").forEach { item ->
                            FilterChip(
                                selected = loader == item,
                                onClick = { loader = item },
                                label = { Text(item) },
                            )
                        }
                    }
                    Text(
                        "RAM: ${ramGb.toInt()} GB",
                        fontSize = 12.sp,
                        color = VieColors.InkSecondary,
                    )
                    Slider(value = ramGb, onValueChange = { ramGb = it }, valueRange = 1f..8f, steps = 6)
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        onCreate(name, "1.21.11", loader, ramGb.toInt() * 1024)
                        showCreate = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = VieColors.Crimson),
                ) { Text(if (isVi) "Tạo" else "Create") }
            },
            dismissButton = {
                TextButton(onClick = { showCreate = false }) { Text(if (isVi) "Hủy" else "Cancel") }
            },
        )
    }
}
